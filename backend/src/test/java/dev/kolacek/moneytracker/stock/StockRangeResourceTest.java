package dev.kolacek.moneytracker.stock;

import static dev.kolacek.moneytracker.TestTokens.as;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.kolacek.moneytracker.Parallel;
import dev.kolacek.moneytracker.TestTokens;
import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

@QuarkusTest
@WithTestResource(value = TestTokens.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class StockRangeResourceTest {

    private static final String PATH = "/api/stock-ranges";
    private static final String TODAY = "2026-12-30";

    /** Each value is the JSON of the field. */
    private static final Map<String, String> EXAMPLE = Map.of(
            "ticker", "\"AAA\"",
            "currency", "\"USD\"",
            "expensiveAbove", "200.00",
            "reasonableFrom", "180.00",
            "attractiveFrom", "160.00",
            "veryAttractiveFrom", "140.00",
            "price", "170.00",
            "date", "\"2026-12-30\"",
            "note", "\"Invented example\"");

    private static final List<Integer> ONE_TO_COUNT =
            IntStream.rangeClosed(1, Parallel.COUNT).boxed().toList();

    /** New users for every test, so no test sees the data of another one. */
    private final String owner = "user_" + UUID.randomUUID();

    private final String stranger = "user_" + UUID.randomUUID();

    @BeforeEach
    void setTime() {
        time(TODAY + "T11:00:00Z");
    }

    @Test
    void answersLikeTheExampleInTheContract() {
        String added = add(owner, stock()).statusCode(201).extract().asString();
        String stocks = get(owner)
                .statusCode(200)
                .body("keySet()", contains("stocks"))
                .body(
                        "stocks[0].keySet()",
                        containsInAnyOrder(
                                "id",
                                "ticker",
                                "currency",
                                "expensiveAbove",
                                "reasonableFrom",
                                "attractiveFrom",
                                "veryAttractiveFrom",
                                "price",
                                "assessment",
                                "date",
                                "note"))
                .body("stocks.ticker", contains("AAA"))
                .body("stocks.currency", contains("USD"))
                .body("stocks.expensiveAbove", contains(200f))
                .body("stocks.reasonableFrom", contains(180f))
                .body("stocks.attractiveFrom", contains(160f))
                .body("stocks.veryAttractiveFrom", contains(140f))
                .body("stocks.price", contains(170f))
                .body("stocks.assessment", contains("ATTRACTIVE"))
                .body("stocks.date", contains(TODAY))
                .body("stocks.note", contains("Invented example"))
                .extract()
                .asString();
        assertEquals(added, stocks);
        assertTrue(stocks.contains("\"expensiveAbove\":200.00,"), stocks);
    }

    @Test
    void aNewUserHasNoStocks() {
        get(owner).statusCode(200).body("keySet()", contains("stocks")).body("stocks", empty());
    }

    @Test
    void stocksAreSortedByTicker() {
        for (String ticker : List.of("CCC", "AAA", "DDD", "BBB")) {
            add(owner, stock("ticker", quoted(ticker))).statusCode(201);
        }
        get(owner).body("stocks.ticker", contains("AAA", "BBB", "CCC", "DDD"));
        String id = id(owner, "AAA");
        update(owner, id, stock("ticker", "\"EEE\""))
                .statusCode(200)
                .body("stocks.ticker", contains("BBB", "CCC", "DDD", "EEE"))
                .body("stocks[3].id", equalTo(id));
    }

    @Test
    void priceAndNoteCanBeMissing() {
        add(owner, stock("price", null, "note", null))
                .statusCode(201)
                .body("stocks[0].keySet().size()", equalTo(11))
                .body("stocks.price", contains(nullValue()))
                .body("stocks.assessment", contains(nullValue()))
                .body("stocks.note", contains(nullValue()));
    }

    @Test
    void updatesEveryField() {
        add(owner, stock("ticker", "\"BBB\"")).statusCode(201);
        add(owner, stock()).statusCode(201);
        String id = id(owner, "AAA");
        update(
                        owner,
                        id,
                        "{\"ticker\":\"A.1-B\",\"currency\":\"EUR\",\"expensiveAbove\":50,\"reasonableFrom\":40,"
                                + "\"attractiveFrom\":30,\"veryAttractiveFrom\":20,\"price\":10,"
                                + "\"date\":\"2026-11-30\",\"note\":\"Changed\"}")
                .statusCode(200);
        get(owner)
                .body("stocks.ticker", contains("A.1-B", "BBB"))
                .body("stocks[0].id", equalTo(id))
                .body("stocks[0].currency", equalTo("EUR"))
                .body("stocks[0].expensiveAbove", equalTo(50f))
                .body("stocks[0].reasonableFrom", equalTo(40f))
                .body("stocks[0].attractiveFrom", equalTo(30f))
                .body("stocks[0].veryAttractiveFrom", equalTo(20f))
                .body("stocks[0].price", equalTo(10f))
                .body("stocks[0].assessment", equalTo("INVESTIGATE"))
                .body("stocks[0].date", equalTo("2026-11-30"))
                .body("stocks[0].note", equalTo("Changed"))
                // The other row stays as it was.
                .body("stocks[1].price", equalTo(170f))
                .body("stocks[1].note", equalTo("Invented example"));

        update(owner, id, stock("price", "null", "note", "null"))
                .statusCode(200)
                .body("stocks[0].price", nullValue())
                .body("stocks[0].assessment", nullValue())
                .body("stocks[0].note", nullValue());
    }

    @Test
    void deletesAStock() {
        add(owner, stock()).statusCode(201);
        add(owner, stock("ticker", "\"BBB\"")).statusCode(201);
        String id = id(owner, "AAA");
        delete(owner, id).statusCode(200).body("stocks.ticker", contains("BBB"));
        delete(owner, id).statusCode(404);
        update(owner, id, stock()).statusCode(404);
        get(owner).body("stocks.ticker", contains("BBB"));
        // The ticker is free again.
        add(owner, stock()).statusCode(201).body("stocks.ticker", contains("AAA", "BBB"));
    }

    @Test
    void aTickerIsThereOnlyOnce() {
        add(owner, stock()).statusCode(201);
        add(owner, stock("ticker", "\"BBB\"")).statusCode(201);
        String before = get(owner).extract().asString();

        add(owner, stock("price", "1")).statusCode(409);
        update(owner, id(owner, "BBB"), stock("price", "1")).statusCode(409);
        assertEquals(before, get(owner).extract().asString());

        // Its own ticker is not in the way.
        update(owner, id(owner, "AAA"), stock("price", "1"))
                .statusCode(200)
                .body("stocks.price", contains(1, 170f));
    }

    @Test
    void unknownIdsAreNotFound() {
        add(owner, stock()).statusCode(201);
        for (String id : List.of(UUID.randomUUID().toString(), "not-an-id")) {
            // Also with a ticker that is already there.
            update(owner, id, stock()).statusCode(404);
            update(owner, id, stock("ticker", "\"BBB\"")).statusCode(404);
            delete(owner, id).statusCode(404);
        }
    }

    @Test
    void acceptsTheLimits() {
        String largest = stock(
                "ticker", "\"ABCDEFGHIJ.45-9\"",
                "expensiveAbove", "999999999999.99",
                "reasonableFrom", "999999999999.98",
                "attractiveFrom", "0.02",
                "veryAttractiveFrom", "0.01",
                "price", "999999999999.99",
                "note", quoted("p".repeat(500)));
        add(owner, largest).statusCode(201);
        add(owner, stock("ticker", "\"0\"", "price", "0.01", "date", "\"0001-01-01\"")).statusCode(201);
        String stocks = get(owner)
                .statusCode(200)
                .body("stocks.ticker", contains("0", "ABCDEFGHIJ.45-9"))
                .body("stocks.assessment", contains("INVESTIGATE", "REASONABLE"))
                .body("stocks.date", contains("0001-01-01", TODAY))
                .body("stocks[1].note.length()", equalTo(500))
                .extract()
                .asString();
        assertTrue(
                stocks.contains("\"expensiveAbove\":999999999999.99,\"reasonableFrom\":999999999999.98,"
                        + "\"attractiveFrom\":0.02,\"veryAttractiveFrom\":0.01,\"price\":999999999999.99,"),
                stocks);

        // Days that the old calendar in java.sql.Date does not have, or has elsewhere.
        for (String date : List.of("1000-02-28", "1582-10-10")) {
            update(owner, id(owner, "0"), stock("ticker", "\"0\"", "date", quoted(date))).statusCode(200);
            get(owner).statusCode(200).body("stocks.date", contains(date, TODAY));
        }
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "", " ", "aaa", "AAa", ".A", "-A", "A A", " A", "A ", "A\\n", "A_A", "A/A", "Á", "Ａ", "A\\u0000",
                "ABCDEFGHIJKLMNOP"
            })
    void refusesAnInvalidTicker(String ticker) {
        assertRefused(stock("ticker", quoted(ticker)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "usd", "US", "USDT", "US1", "US ", "USD\\n", "ÁBC", "$"})
    void refusesAnInvalidCurrency(String currency) {
        assertRefused(stock("currency", quoted(currency)));
    }

    /** With every other field valid. In most cases the limits also go down, so that only one rule can refuse them. */
    @ParameterizedTest
    @MethodSource
    void refusesAnInvalidAmount(String field, String amount) {
        assertRefused(stock(field, amount));
    }

    static Stream<Arguments> refusesAnInvalidAmount() {
        return Stream.of(
                        Stream.of("expensiveAbove", "reasonableFrom", "attractiveFrom", "veryAttractiveFrom", "price")
                                .flatMap(field -> Stream.of(
                                                "0", "-1", "0.001", "1000000000000", "1e2147483647", "12e2147483646",
                                                "1e500000000", "1e-2147483647", "\"150\"", "\"\"", "true", "NaN")
                                        .map(amount -> Arguments.of(field, amount))),
                        Stream.of(
                                Arguments.of("expensiveAbove", "200.001"),
                                Arguments.of("reasonableFrom", "180.001"),
                                Arguments.of("attractiveFrom", "160.001"),
                                Arguments.of("veryAttractiveFrom", "140.001"),
                                Arguments.of("price", "170.001")))
                .flatMap(cases -> cases);
    }

    @ParameterizedTest
    @CsvSource({
        "expensiveAbove, 180.00",
        "expensiveAbove, 179.99",
        "reasonableFrom, 160.00",
        "reasonableFrom, 159.99",
        "attractiveFrom, 140.00",
        "attractiveFrom, 139.99",
        // The same number written in another way.
        "expensiveAbove, 180",
        "veryAttractiveFrom, 160",
    })
    void refusesLimitsThatDoNotGoDown(String field, String limit) {
        assertRefused(stock(field, limit));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "\"2026-12-31\"",
                "\"9999-12-31\"",
                "\"+10000-01-01\"",
                "\"+999999999-12-31\"",
                "\"0000-01-01\"",
                "\"-4800-01-01\"",
                "\"-999999999-01-01\"",
                "\"2026-02-29\"",
                "\"30.12.2026\"",
                "\"2026-11-02T10:00\"",
                "\"2026-11-02T23:30:00Z\"",
                "\"\"",
                "20000",
            })
    void refusesAnInvalidDate(String date) {
        assertRefused(stock("date", date));
    }

    @Test
    void refusesAnInvalidNote() {
        assertRefused(stock("note", quoted("p".repeat(501))));
        assertRefused(stock("note", "\"a\\u0000b\""));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "ticker", "currency", "expensiveAbove", "reasonableFrom", "attractiveFrom", "veryAttractiveFrom", "date"
            })
    void refusesAMissingField(String field) {
        assertRefused(stock(field, null));
        assertRefused(stock(field, "null"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "null", "[]", "{", ""})
    void refusesAnInvalidBody(String body) {
        assertRefused(body);
    }

    @Test
    void storesABlankNoteAsNull() {
        String blank = stock("note", "\" \\u00a0\\u200b\"");
        add(owner, blank).statusCode(201).body("stocks.note", contains(nullValue()));
        update(owner, id(owner, "AAA"), blank).statusCode(200).body("stocks.note", contains(nullValue()));
    }

    /** Midnight in Prague, still the previous day in UTC. In summer Prague is two hours ahead, in winter one. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-29T23:00:00Z, 2026-12-30, 2026-12-31",
        "2026-12-31T23:00:00Z, 2027-01-01, 2027-01-02",
        "2026-06-30T22:00:00Z, 2026-07-01, 2026-07-02",
    })
    void theDayStartsAtMidnightInPrague(String now, String today, String tomorrow) {
        time(now);
        add(owner, stock("date", quoted(tomorrow))).statusCode(400);
        add(owner, stock("date", quoted(today))).statusCode(201).body("stocks.date", contains(today));
        String id = id(owner, "AAA");
        update(owner, id, stock("date", quoted(tomorrow))).statusCode(400);
        update(owner, id, stock("date", quoted(today))).statusCode(200);

        time(Instant.parse(now).minusSeconds(1).toString());
        update(owner, id, stock("date", quoted(today))).statusCode(400);
    }

    /** Never a 409 for a foreign id: it would say that the stock exists. */
    @Test
    void strangerHasTheirOwnStocks() {
        add(owner, stock()).statusCode(201);
        add(owner, stock("ticker", "\"BBB\"")).statusCode(201);
        String before = get(owner).extract().asString();
        String id = id(owner, "AAA");

        get(stranger).statusCode(200).body("stocks", empty());
        // The same ticker as the owner has.
        add(stranger, stock("price", "250"))
                .statusCode(201)
                .body("stocks.ticker", contains("AAA"))
                .body("stocks.assessment", contains("EXPENSIVE"));
        for (String ticker : List.of("AAA", "BBB", "CCC")) {
            update(stranger, id, stock("ticker", quoted(ticker))).statusCode(404);
        }
        delete(stranger, id).statusCode(404);
        assertEquals(before, get(owner).extract().asString());

        String own = id(stranger, "AAA");
        update(stranger, own, stock("ticker", "\"BBB\""))
                .statusCode(200)
                .body("stocks.ticker", contains("BBB"));
        delete(stranger, own).statusCode(200).body("stocks", empty());
        assertEquals(before, get(owner).extract().asString());
    }

    @RepeatedTest(10)
    void addingTheSameTickerInParallelSucceedsOnce() {
        assertEquals(
                onceThen(201, 409),
                Parallel.run(i -> add(owner, stock()).extract().statusCode()));
        get(owner).body("stocks.ticker", contains("AAA"));
    }

    @RepeatedTest(5)
    void givingStocksTheSameTickerInParallelSucceedsOnce() {
        List<String> ids = addSeveral();
        assertEquals(
                onceThen(200, 409),
                Parallel.run(i -> update(owner, ids.get(i), stock()).extract().statusCode()));
        get(owner).body("stocks.ticker.count { it == 'AAA' }", equalTo(1));
    }

    @RepeatedTest(5)
    void deletingTheSameStockInParallelSucceedsOnce() {
        add(owner, stock()).statusCode(201);
        String id = id(owner, "AAA");
        assertEquals(
                onceThen(200, 404),
                Parallel.run(i -> delete(owner, id).extract().statusCode()));
    }

    /** Each answer has to contain everything that was saved before it, so no two answers are the same. */
    @RepeatedTest(5)
    void parallelChangesAnswerWithTheCurrentStocks() {
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> add(owner, stock("ticker", quoted("T" + i))).extract().path("stocks.size()")));
        List<String> ids = get(owner).extract().path("stocks.id");
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> update(owner, ids.get(i), stock("ticker", quoted("T" + i), "note", "\"New\""))
                        .extract()
                        .path("stocks.count { it.note == 'New' }")));
        // One more than is deleted, so that the numbers left are again 1 to COUNT.
        add(owner, stock()).statusCode(201);
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> delete(owner, ids.get(i)).extract().path("stocks.size()")));
    }

    private static List<Integer> onceThen(int first, int others) {
        return IntStream.range(0, Parallel.COUNT)
                .mapToObj(i -> i == 0 ? first : others)
                .toList();
    }

    /** Neither as a new stock nor as a change of one, and nothing is saved. */
    private void assertRefused(String body) {
        if (get(owner).extract().<Integer>path("stocks.size()") == 0) {
            add(owner, stock()).statusCode(201);
        }
        String before = get(owner).extract().asString();
        add(owner, body).statusCode(400);
        update(owner, id(owner, "AAA"), body).statusCode(400);
        assertEquals(before, get(owner).extract().asString());
    }

    /** Returns the ids. */
    private List<String> addSeveral() {
        for (int i = 0; i < Parallel.COUNT; i++) {
            add(owner, stock("ticker", quoted("T" + i))).statusCode(201);
        }
        return get(owner).extract().path("stocks.id");
    }

    private static String id(String user, String ticker) {
        return get(user).extract().path("stocks.find { it.ticker == '%s' }.id".formatted(ticker));
    }

    /** The example with other values of some fields: name and JSON in turns, null leaves the field out. */
    private static String stock(String... changes) {
        Map<String, String> fields = new TreeMap<>(EXAMPLE);
        for (int i = 0; i < changes.length; i += 2) {
            if (changes[i + 1] == null) {
                fields.remove(changes[i]);
            } else {
                fields.put(changes[i], changes[i + 1]);
            }
        }
        return fields.entrySet().stream()
                .map(field -> quoted(field.getKey()) + ":" + field.getValue())
                .collect(Collectors.joining(",", "{", "}"));
    }

    private static String quoted(String text) {
        return "\"" + text + "\"";
    }

    private static void time(String now) {
        QuarkusMock.installMockForType(Clock.fixed(Instant.parse(now), ZoneOffset.UTC), Clock.class);
    }

    private static ValidatableResponse get(String user) {
        return as(user).get(PATH).then();
    }

    private static ValidatableResponse add(String user, String body) {
        return as(user).body(body).post(PATH).then();
    }

    private static ValidatableResponse update(String user, String id, String body) {
        return as(user).body(body).put(PATH + "/" + id).then();
    }

    private static ValidatableResponse delete(String user, String id) {
        return as(user).delete(PATH + "/" + id).then();
    }
}
