package dev.kolacek.moneytracker.portfolio;

import static dev.kolacek.moneytracker.TestTokens.as;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.kolacek.moneytracker.Parallel;
import dev.kolacek.moneytracker.TestTokens;
import dev.kolacek.moneytracker.rate.Currency;
import dev.kolacek.moneytracker.rate.Rate;
import dev.kolacek.moneytracker.rate.RateRepository;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import io.restassured.response.ValidatableResponse;
import jakarta.inject.Inject;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

@QuarkusTest
@WithTestResource(value = TestTokens.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class PortfolioResourceTest {

    private static final String FUND = item("STOCKS", "Fond", "CZK", "10000");
    private static final String EUROS = item("CASH", "Eura", "EUR", "100");
    private static final String BITCOIN = item("CRYPTO", "Bitcoin", "BTC", "0.5");
    private static final String PURCHASE = purchase("2026-11-02", "1900", "79");
    private static final List<Integer> ONE_TO_COUNT =
            IntStream.rangeClosed(1, Parallel.COUNT).boxed().toList();

    /** New users for every test, so no test sees the data of another one. */
    private final String owner = "user_" + UUID.randomUUID();

    private final String stranger = "user_" + UUID.randomUUID();

    @Inject
    RateRepository rates;

    @Inject
    PortfolioService service;

    @Inject
    PortfolioRepository items;

    /** The rates are shared by all users, so by all tests as well. */
    @BeforeEach
    void setRates() {
        rates("25", "2000000");
    }

    @Test
    void answersLikeTheExampleInTheContract() {
        rates("25", null);
        String euros = addItem(
                owner,
                "{\"type\":\"CASH\",\"name\":\"Eura\",\"currency\":\"EUR\",\"amount\":100,"
                        + "\"note\":\"spořicí účet\"}");
        addItem(owner, item("STOCKS", "Fond", "CZK", "10000.00"));
        addPurchase(owner, euros, purchase("2026-10-05", "1900.00", "79"));
        addPurchase(owner, euros, purchase("2026-11-02", "1900.00", "79"));

        get(owner)
                .statusCode(200)
                .body("keySet()", containsInAnyOrder("total", "types", "rates"))
                .body("total", equalTo(16450f))
                .body("types[0].keySet()", containsInAnyOrder("type", "total", "share", "items"))
                .body("types.type", contains("STOCKS", "CASH"))
                .body("types.total", contains(10000f, 6450f))
                .body("types.share", contains(60.8f, 39.2f))
                .body(
                        "types[0].items[0].keySet()",
                        containsInAnyOrder(
                                "id",
                                "name",
                                "currency",
                                "amount",
                                "note",
                                "quantity",
                                "value",
                                "averagePrice",
                                "purchases"))
                .body("types[0].items[0].name", equalTo("Fond"))
                .body("types[0].items[0].currency", equalTo("CZK"))
                .body("types[0].items[0].amount", equalTo(10000f))
                .body("types[0].items[0].note", nullValue())
                .body("types[0].items[0].quantity", equalTo(10000f))
                .body("types[0].items[0].value", equalTo(10000f))
                .body("types[0].items[0].averagePrice", nullValue())
                .body("types[0].items[0].purchases", empty())
                .body("types[1].items[0].id", equalTo(euros))
                .body("types[1].items[0].name", equalTo("Eura"))
                .body("types[1].items[0].currency", equalTo("EUR"))
                .body("types[1].items[0].amount", equalTo(100f))
                .body("types[1].items[0].note", equalTo("spořicí účet"))
                .body("types[1].items[0].quantity", equalTo(258f))
                .body("types[1].items[0].value", equalTo(6450f))
                .body("types[1].items[0].averagePrice", equalTo(24.05f))
                .body(
                        "types[1].items[0].purchases[0].keySet()",
                        containsInAnyOrder("id", "date", "czk", "quantity"))
                .body("types[1].items[0].purchases.date", contains("2026-11-02", "2026-10-05"))
                .body("types[1].items[0].purchases.czk", contains(1900f, 1900f))
                .body("types[1].items[0].purchases.quantity", contains(79f, 79f))
                .body("rates[0].keySet()", containsInAnyOrder("currency", "czk", "validAt"))
                .body("rates.currency", contains("EUR"))
                .body("rates.czk", contains(25f))
                .body("rates.validAt", contains("2026-12-22T23:00:00Z"));
    }

    @Test
    void emptyPortfolioHasATotalOfZero() {
        get(owner)
                .statusCode(200)
                .body("total", equalTo(0))
                .body("types", empty())
                .body("rates.currency", containsInAnyOrder("EUR", "BTC"));
    }

    @Test
    void aTotalOfZeroHasNoShares() {
        addItem(owner, item("CASH", "Prázdný účet", "CZK", "0"));
        get(owner).body("types.share", contains(nullValue()));
        assertEquals(0, total().orElseThrow().signum());
    }

    @Test
    void typesComeInAFixedOrderAndLinesInTheOrderTheyWereAdded() {
        for (String type : List.of("BONDS", "CASH", "REAL_ESTATE", "CRYPTO", "STOCKS")) {
            for (String name : List.of("c", "a", "b")) {
                addItem(owner, item(type, name, "CZK", "1"));
            }
        }
        get(owner)
                .body("types.type", contains("STOCKS", "CRYPTO", "REAL_ESTATE", "CASH", "BONDS"))
                .body("types.share", contains(20f, 20f, 20f, 20f, 20f))
                .body("types.items.name.flatten().join('')", equalTo("cab".repeat(5)));
    }

    @Test
    void sharesAddUpToAHundredWithinRounding() {
        for (String type : List.of("STOCKS", "CRYPTO", "CASH")) {
            addItem(owner, item(type, "a", "CZK", "1"));
        }
        get(owner).body("types.share", contains(33.3f, 33.3f, 33.3f));
    }

    @Test
    void updatesALineAndMovesItToAnotherType() {
        String id = addItem(owner, FUND);
        as(owner)
                .body("{\"type\":\"BONDS\",\"name\":\"Dluhopis\",\"currency\":\"EUR\",\"amount\":10.12345678,"
                        + "\"note\":\"do 2030\"}")
                .put("/api/portfolio/items/" + id)
                .then()
                .statusCode(200)
                .body("total", equalTo(253.09f))
                .body("types.type", contains("BONDS"))
                .body("types[0].items[0].id", equalTo(id))
                .body("types[0].items[0].name", equalTo("Dluhopis"))
                .body("types[0].items[0].currency", equalTo("EUR"))
                .body("types[0].items[0].note", equalTo("do 2030"));
        assertTrue(get(owner).extract().asString().contains("\"amount\":10.12345678,"));
        assertEquals(new BigDecimal("253.09"), total().orElseThrow());
    }

    @Test
    void deletesALineWithItsPurchases() {
        String euros = addItem(owner, EUROS);
        String purchase = addPurchase(owner, euros, PURCHASE);
        addItem(owner, FUND);
        as(owner)
                .delete("/api/portfolio/items/" + euros)
                .then()
                .statusCode(200)
                .body("types.type", contains("STOCKS"))
                .body("total", equalTo(10000f));
        as(owner).delete("/api/portfolio/items/" + euros).then().statusCode(404);
        as(owner).delete("/api/purchases/" + purchase).then().statusCode(404);
    }

    @Test
    void listsPurchasesNewestFirstAndDeletesThem() {
        String id = addItem(owner, BITCOIN);
        String middle = addPurchase(owner, id, purchase("2026-05-01", "100000", "0.05"));
        String newest = addPurchase(owner, id, purchase("2026-06-01", "100000", "0.05"));
        String oldest = addPurchase(owner, id, purchase("2026-04-01", "100000", "0.05"));
        String sameDay = addPurchase(owner, id, purchase("2026-05-01", "100000", "0.05"));
        get(owner)
                .body("types[0].items[0].purchases.id", contains(newest, sameDay, middle, oldest))
                .body("types[0].items[0].averagePrice", equalTo(2000000f))
                .body("total", equalTo(1400000f));

        as(owner)
                .delete("/api/purchases/" + sameDay)
                .then()
                .statusCode(200)
                .body("types[0].items[0].purchases.id", contains(newest, middle, oldest))
                .body("total", equalTo(1300000f));
        as(owner).delete("/api/purchases/" + sameDay).then().statusCode(404);
    }

    @Test
    void refusesAPurchaseOfCrowns() {
        String id = addItem(owner, FUND);
        as(owner).body(PURCHASE).post(purchasesOf(id)).then().statusCode(409);
        get(owner).body("types[0].items[0].purchases", empty());
    }

    @Test
    void currencyStaysTheSameWhileThereArePurchases() {
        String id = addItem(owner, EUROS);
        String purchase = addPurchase(owner, id, PURCHASE);
        for (String other : List.of("CZK", "BTC")) {
            as(owner)
                    .body(item("CASH", "Jiné", other, "1"))
                    .put("/api/portfolio/items/" + id)
                    .then()
                    .statusCode(409);
        }
        get(owner).body("types[0].items.name", contains("Eura")).body("types[0].items.currency", contains("EUR"));

        // Everything else can change, and the currency too once the purchases are gone.
        as(owner)
                .body(item("CASH", "Eura", "EUR", "5"))
                .put("/api/portfolio/items/" + id)
                .then()
                .statusCode(200)
                .body("types[0].items.purchases.flatten().size()", equalTo(1));
        as(owner).delete("/api/purchases/" + purchase).then().statusCode(200);
        as(owner)
                .body(item("CASH", "Koruny", "CZK", "5"))
                .put("/api/portfolio/items/" + id)
                .then()
                .statusCode(200);
    }

    @Test
    void withoutARateThereIsNoTotal() {
        rates(null, "2000000");
        String euros = addItem(owner, EUROS);
        addPurchase(owner, euros, PURCHASE);
        addItem(owner, item("CASH", "Koruny", "CZK", "500"));
        addItem(owner, FUND);
        addItem(owner, BITCOIN);

        get(owner)
                .statusCode(200)
                .body("keySet()", containsInAnyOrder("total", "types", "rates"))
                .body("total", nullValue())
                .body("types.type", contains("STOCKS", "CRYPTO", "CASH"))
                .body("types.total", contains(10000f, 1000000f, null))
                .body("types.share", contains(nullValue(), nullValue(), nullValue()))
                .body("types[2].items.value", contains(null, 500f))
                .body("types[2].items.quantity", contains(179f, 500f))
                .body("types[2].items.averagePrice", contains(24.05f, null))
                .body("rates.currency", contains("BTC"));
        assertEquals(Optional.empty(), total());

        rates("25", "2000000");
        get(owner).body("total", equalTo(1014975f)).body("types.total", contains(10000f, 1000000f, 4975f));
        assertEquals(new BigDecimal("1014975.00"), total().orElseThrow());
    }

    @Test
    void aMissingRateOfAnUnusedCurrencyDoesNotMatter() {
        rates(null, null);
        addItem(owner, FUND);
        get(owner).body("total", equalTo(10000f)).body("types.share", contains(100f)).body("rates", empty());
    }

    @Test
    void storesABlankNoteAsNull() {
        String blank = "{\"type\":\"CASH\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,"
                + "\"note\":\" \\u00a0\\u200b\"}";
        String id = addItem(owner, blank);
        get(owner).body("types[0].items[0].note", nullValue());
        as(owner)
                .body(blank)
                .put("/api/portfolio/items/" + id)
                .then()
                .statusCode(200)
                .body("types[0].items[0].note", nullValue());
    }

    @Test
    void acceptsTheLimits() {
        addItem(owner, item("STOCKS", "n".repeat(100), "CZK", "9999999999.99"));
        String id = addItem(
                owner,
                "{\"type\":\"CRYPTO\",\"name\":\"a\",\"currency\":\"BTC\",\"amount\":9999999999.99999999,"
                        + "\"note\":\"%s\"}".formatted("p".repeat(500)));
        addPurchase(owner, id, purchase("0001-01-01", "999999999999.99", "9999999999.99999999"));
        addPurchase(owner, id, purchase(today().toString(), "0.01", "0.00000001"));
        // Zeros at the end are not decimals.
        addItem(owner, item("STOCKS", "a", "CZK", "1.5000"));

        String portfolio = get(owner)
                .statusCode(200)
                .body("types[1].items[0].purchases.date", contains(today().toString(), "0001-01-01"))
                .extract()
                .asString();
        assertTrue(portfolio.contains("\"amount\":9999999999.99999999,"), portfolio);
        assertTrue(portfolio.contains("\"quantity\":19999999999.99999999,"), portfolio);
        assertTrue(portfolio.contains("\"czk\":999999999999.99,"), portfolio);
    }

    /**
     * Days that the old calendar in java.sql.Date does not have, or has elsewhere. Read many times, because the driver
     * switches to its binary format, which breaks other days, only after a few runs of a query.
     */
    @ParameterizedTest
    @ValueSource(strings = {"1000-02-28", "1582-10-10"})
    void keepsDaysOfTheOldCalendar(String date) {
        addPurchase(owner, addItem(owner, EUROS), purchase(date, "1", "1"));
        for (int i = 0; i < 10; i++) {
            get(owner).statusCode(200).body("types[0].items[0].purchases.date", contains(date));
        }
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\",\"currency\":\"CZK\",\"note\":null}",
                "{\"type\":\"GOLD\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"cash\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":3,\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"3\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\",\"currency\":\"USD\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\",\"currency\":0,\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\" \",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"\\u00a0\\u200b\\ufeff\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\\u0000b\",\"currency\":\"CZK\",\"amount\":1,\"note\":null}",
                "{\"type\":\"CASH\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":\"a\\u0000b\"}",
                "null",
                "[]",
                "{",
            })
    void refusesAnInvalidLine(String body) {
        assertLineIsRefused(body);
    }

    @Test
    void refusesTooLongTexts() {
        assertLineIsRefused(item("CASH", "n".repeat(101), "CZK", "1"));
        assertLineIsRefused("{\"type\":\"CASH\",\"name\":\"a\",\"currency\":\"CZK\",\"amount\":1,\"note\":\"%s\"}"
                .formatted("p".repeat(501)));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "-1",
                "-0.00000001",
                "10000000000",
                "0.000000001",
                "1e2147483647",
                "12e2147483646",
                "1e500000000",
                "1e-2147483647",
                "1e-500000000",
                "\"1\"",
                "\"\"",
                "null",
                "true",
                "NaN",
            })
    void refusesAnInvalidAmount(String amount) {
        assertLineIsRefused(item("CASH", "a", "EUR", amount));
    }

    @Test
    void crownsHaveTwoDecimalsAtMost() {
        assertLineIsRefused(item("CASH", "a", "CZK", "1.001"));
        String id = addItem(owner, item("CASH", "a", "EUR", "1.001"));
        as(owner)
                .body(item("CASH", "a", "CZK", "1.001"))
                .put("/api/portfolio/items/" + id)
                .then()
                .statusCode(400);
    }

    @ParameterizedTest
    @MethodSource
    void refusesAnInvalidPurchase(String body) {
        String id = addItem(owner, EUROS);
        as(owner).body(body).post(purchasesOf(id)).then().statusCode(400);
        get(owner).body("types[0].items[0].purchases", empty());
    }

    static Stream<String> refusesAnInvalidPurchase() {
        Stream<String> czk = Stream.of("0", "-1", "0.001", "1.001", "1000000000000", "1e2147483647", "1e-2147483647")
                .map(value -> purchase("2026-11-02", value, "1"));
        Stream<String> quantity = Stream.of(
                        "0", "-1", "0.000000001", "1.000000001", "10000000000", "1e2147483647", "12e2147483646",
                        "1e-2147483647", "\"1\"")
                .map(value -> purchase("2026-11-02", "1", value));
        Stream<String> date = Stream.of(
                        "2026-02-30", "02.11.2026", "", "0000-01-01", "-4800-01-01", "+999999999-12-31",
                        "2026-11-02T23:30:00Z", "2026-11-02T10:00")
                .map(value -> purchase(value, "1", "1"));
        return Stream.of(
                        czk,
                        quantity,
                        date,
                        Stream.of(
                                purchase(today().plusDays(1).toString(), "1", "1"),
                                "{\"date\":20000,\"czk\":1,\"quantity\":1}",
                                "{\"date\":9223372036854775807,\"czk\":1,\"quantity\":1}",
                                "{\"czk\":1,\"quantity\":1}",
                                "{\"date\":\"2026-11-02\",\"quantity\":1}",
                                "{\"date\":\"2026-11-02\",\"czk\":1}",
                                "null"))
                .flatMap(bodies -> bodies);
    }

    @Test
    void unknownIdsAreNotFound() {
        for (String id : List.of(UUID.randomUUID().toString(), "not-an-id")) {
            as(owner).body(FUND).put("/api/portfolio/items/" + id).then().statusCode(404);
            as(owner).delete("/api/portfolio/items/" + id).then().statusCode(404);
            as(owner).body(PURCHASE).post(purchasesOf(id)).then().statusCode(404);
            as(owner).delete("/api/purchases/" + id).then().statusCode(404);
        }
    }

    @Test
    void strangerHasTheirOwnPortfolio() {
        addItem(owner, FUND);
        get(stranger).statusCode(200).body("total", equalTo(0)).body("types", empty());
        addItem(stranger, item("CASH", "Koruny", "CZK", "1"));
        get(stranger).body("total", equalTo(1f)).body("types.items.name.flatten()", contains("Koruny"));
        get(owner).body("total", equalTo(10000f)).body("types.items.name.flatten()", contains("Fond"));
        assertEquals(new BigDecimal("10000.00"), total().orElseThrow());
    }

    /** Never a 409: it would say that the line exists. */
    @Test
    void strangerCannotTouchALineOrItsPurchases() {
        String crowns = addItem(owner, FUND);
        String euros = addItem(owner, EUROS);
        String purchase = addPurchase(owner, euros, PURCHASE);
        String before = get(owner).extract().asString();

        for (String id : List.of(crowns, euros)) {
            as(stranger).body(BITCOIN).put("/api/portfolio/items/" + id).then().statusCode(404);
            as(stranger).body(PURCHASE).post(purchasesOf(id)).then().statusCode(404);
            as(stranger).delete("/api/portfolio/items/" + id).then().statusCode(404);
        }
        as(stranger).delete("/api/purchases/" + purchase).then().statusCode(404);

        // The same with lines of their own, which must not open the way to someone else's purchase.
        addPurchase(stranger, addItem(stranger, EUROS), PURCHASE);
        as(stranger).delete("/api/purchases/" + purchase).then().statusCode(404);

        assertEquals(before, get(owner).extract().asString());
    }

    @RepeatedTest(5)
    void deletingTheSameLineInParallelSucceedsOnce() {
        String id = addItem(owner, EUROS);
        addPurchase(owner, id, PURCHASE);
        assertEquals(
                onceThen(200, 404),
                Parallel.run(i -> as(owner).delete("/api/portfolio/items/" + id).statusCode()));
    }

    @RepeatedTest(5)
    void deletingTheSamePurchaseInParallelSucceedsOnce() {
        String id = addPurchase(owner, addItem(owner, EUROS), PURCHASE);
        assertEquals(
                onceThen(200, 404),
                Parallel.run(i -> as(owner).delete("/api/purchases/" + id).statusCode()));
    }

    @RepeatedTest(5)
    void deletingPurchasesInParallelAnswersWithTheCurrentPortfolio() {
        String id = addItem(owner, EUROS);
        // One more than is deleted, so that the numbers left are again 1 to COUNT.
        addPurchase(owner, id, PURCHASE);
        List<String> ids = IntStream.range(0, Parallel.COUNT)
                .mapToObj(i -> addPurchase(owner, id, PURCHASE))
                .toList();
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i ->
                        as(owner).delete("/api/purchases/" + ids.get(i)).path("types[0].items[0].purchases.size()")));
    }

    /** Whichever comes first wins, and the other one gets a 409. */
    @RepeatedTest(20)
    void crownsNeverEndUpWithPurchases() {
        String id = addItem(owner, EUROS);
        List<Integer> answers = Parallel.run(i -> i % 2 == 0
                ? as(owner).body(PURCHASE).post(purchasesOf(id)).statusCode()
                : as(owner)
                        .body(item("CASH", "Koruny", "CZK", "1"))
                        .put("/api/portfolio/items/" + id)
                        .statusCode());
        int purchases = get(owner).extract().path("types[0].items[0].purchases.size()");
        boolean crowns = "CZK".equals(get(owner).extract().path("types[0].items[0].currency"));
        assertEquals(crowns ? 0 : Parallel.COUNT / 2, purchases);
        assertEquals(
                Stream.concat(
                                IntStream.range(0, Parallel.COUNT / 2).mapToObj(i -> crowns ? 200 : 201),
                                IntStream.range(0, Parallel.COUNT / 2).mapToObj(i -> 409))
                        .toList(),
                answers);
    }

    /** A line may disappear before the purchase is added, but not in the middle of it. */
    @RepeatedTest(5)
    void addingAPurchaseToALineThatIsBeingDeleted() {
        String id = addItem(owner, EUROS);
        List<Integer> answers = Parallel.run(i -> i == 0
                ? as(owner).delete("/api/portfolio/items/" + id).statusCode()
                : as(owner).body(PURCHASE).post(purchasesOf(id)).statusCode());
        assertTrue(List.of(200, 201, 404).containsAll(answers), answers::toString);
        get(owner).body("types", empty());
    }

    /** Each answer has to contain everything that was saved before it, so no two answers are the same. */
    @RepeatedTest(5)
    void parallelChangesAnswerWithTheCurrentPortfolio() {
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> as(owner).body(EUROS).post("/api/portfolio/items").path("types[0].items.size()")));
        List<String> ids = get(owner).extract().path("types[0].items.id");
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> as(owner)
                        .body(PURCHASE)
                        .post(purchasesOf(ids.get(i)))
                        .path("types[0].items.purchases.flatten().size()")));
        assertEquals(
                ONE_TO_COUNT,
                Parallel.run(i -> as(owner)
                        .body(item("CASH", "Změněno", "EUR", "1"))
                        .put("/api/portfolio/items/" + ids.get(i))
                        .path("types[0].items.count { it.name == 'Změněno' }")));
    }

    /** The history has to take the same lock. Otherwise a snapshot could miss a change that is being saved. */
    @Test
    void aSnapshotWaitsForAChangeOfThePortfolioAndContainsIt() throws Exception {
        addItem(owner, FUND);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<Response> snapshot = QuarkusTransaction.requiringNew().call(() -> {
                items.lock(owner);
                PortfolioItem item = new PortfolioItem();
                item.setOwnerId(owner);
                item.apply(new PortfolioItemRequest(PortfolioType.CASH, "a", Currency.CZK, BigDecimal.ONE, null));
                items.persistAndFlush(item);

                Future<Response> saving = executor.submit(() -> as(owner).put("/api/snapshots/today"));
                while (!saving.isDone() && requestsWaitingForALock() == 0) {
                    Thread.sleep(10);
                }
                assertFalse(saving.isDone(), "saved without waiting");
                return saving;
            });
            snapshot.get()
                    .then()
                    .statusCode(200)
                    .body("snapshots.total", contains(10001f))
                    .body("snapshots[0].types.type", contains("STOCKS", "CASH"));
        }
    }

    private long requestsWaitingForALock() {
        return items.getEntityManager()
                .createNativeQuery(
                        "select count(*) from pg_locks where locktype = 'advisory' and not granted", Long.class)
                .getSingleResult();
    }

    private static List<Integer> onceThen(int first, int others) {
        return IntStream.range(0, Parallel.COUNT)
                .mapToObj(i -> i == 0 ? first : others)
                .toList();
    }

    private void assertLineIsRefused(String body) {
        String id = addItem(owner, EUROS);
        as(owner).body(body).post("/api/portfolio/items").then().statusCode(400);
        as(owner).body(body).put("/api/portfolio/items/" + id).then().statusCode(400);
        get(owner).body("types.items.name.flatten()", contains("Eura")).body("total", equalTo(2500f));
        as(owner).delete("/api/portfolio/items/" + id).then().statusCode(200);
    }

    /** Null for a rate that is not known. */
    private void rates(String euro, String bitcoin) {
        QuarkusTransaction.requiringNew().run(() -> {
            rates.deleteAll();
            persistRate(Currency.EUR, euro);
            persistRate(Currency.BTC, bitcoin);
        });
    }

    private void persistRate(Currency currency, String czk) {
        if (czk != null) {
            Rate rate = new Rate();
            rate.setCurrency(currency);
            rate.setCzk(new BigDecimal(czk));
            rate.setValidAt(Instant.parse("2026-12-22T23:00:00Z"));
            rates.persist(rate);
        }
    }

    private Optional<BigDecimal> total() {
        return QuarkusTransaction.requiringNew().call(() -> service.total(owner)).map(PortfolioTotal::czk);
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneId.of("Europe/Prague"));
    }

    private static ValidatableResponse get(String user) {
        return as(user).get("/api/portfolio").then();
    }

    /** Returns the id of the new line, the largest one: ids grow with time. */
    private static String addItem(String user, String body) {
        return as(user)
                .body(body)
                .post("/api/portfolio/items")
                .then()
                .statusCode(201)
                .extract()
                .path("types.items.id.flatten().max()");
    }

    /** Returns the id of the new purchase. */
    private static String addPurchase(String user, String itemId, String body) {
        return as(user)
                .body(body)
                .post(purchasesOf(itemId))
                .then()
                .statusCode(201)
                .extract()
                .path("types.items.purchases.flatten().id.max()");
    }

    private static String purchasesOf(String itemId) {
        return "/api/portfolio/items/" + itemId + "/purchases";
    }

    private static String item(String type, String name, String currency, String amount) {
        return "{\"type\":\"%s\",\"name\":\"%s\",\"currency\":\"%s\",\"amount\":%s,\"note\":null}"
                .formatted(type, name, currency, amount);
    }

    private static String purchase(String date, String czk, String quantity) {
        return "{\"date\":\"%s\",\"czk\":%s,\"quantity\":%s}".formatted(date, czk, quantity);
    }
}
