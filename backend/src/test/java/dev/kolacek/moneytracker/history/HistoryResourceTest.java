package dev.kolacek.moneytracker.history;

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
import dev.kolacek.moneytracker.rate.Currency;
import dev.kolacek.moneytracker.rate.Rate;
import dev.kolacek.moneytracker.rate.RateRepository;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.path.json.JsonPath;
import io.restassured.path.json.config.JsonPathConfig;
import io.restassured.path.json.config.JsonPathConfig.NumberReturnType;
import io.restassured.response.Response;
import io.restassured.response.ValidatableResponse;
import jakarta.inject.Inject;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

@QuarkusTest
@WithTestResource(value = TestTokens.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class HistoryResourceTest {

    private static final String TODAY = "2026-12-28";
    private static final List<Integer> ALL_OK = Collections.nCopies(Parallel.COUNT, 200);

    /** New users for every test, so no test sees the data of another one. */
    private final String owner = "user_" + UUID.randomUUID();

    private final String stranger = "user_" + UUID.randomUUID();

    @Inject
    HistoryRepository history;

    @Inject
    RateRepository rates;

    @Inject
    SessionFactory sessions;

    @BeforeEach
    void setTimeAndRate() {
        time(TODAY + "T11:00:00Z");
        euro("25");
    }

    @Test
    void answersLikeTheExampleInTheContract() {
        addItem(owner, "CASH", "CZK", "30000");
        addItem(owner, "STOCKS", "CZK", "80000");
        saveGoal(owner, "200000", "2027-12-31").statusCode(200);
        save(owner, "2026-11-30", "100000").statusCode(200);
        save(owner, "2026-10-01", "80000").statusCode(200);
        String saved = saveToday(owner).statusCode(200).extract().asString();

        ValidatableResponse history = get(owner);
        assertEquals(json(saved).getMap(""), json(history).getMap(""));
        history.statusCode(200)
                .body("keySet()", containsInAnyOrder("snapshots", "summary", "goal"))
                .body(
                        "snapshots[0].keySet()",
                        containsInAnyOrder("date", "total", "change", "changePercent", "types"))
                .body(
                        "snapshots[2].keySet()",
                        containsInAnyOrder("date", "total", "change", "changePercent", "types"))
                .body("snapshots.date", contains(TODAY, "2026-11-30", "2026-10-01"))
                .body("snapshots.total", contains(110000f, 100000f, 80000f))
                .body("snapshots.change", contains(10000f, 20000f, null))
                .body("snapshots.changePercent", contains(10f, 25f, null))
                .body("snapshots[0].types[0].keySet()", containsInAnyOrder("type", "total"))
                .body("snapshots[0].types.type", contains("STOCKS", "CASH"))
                .body("snapshots[0].types.total", contains(80000f, 30000f))
                .body("snapshots[1].types", empty())
                .body("snapshots[2].types", empty())
                .body("summary.keySet()", containsInAnyOrder("firstDate", "days", "gain", "growthPercent"))
                .body("summary.firstDate", equalTo("2026-10-01"))
                .body("summary.days", equalTo(88))
                .body("summary.gain", equalTo(30000f))
                .body("summary.growthPercent", equalTo(37.5f))
                .body(
                        "goal.keySet()",
                        containsInAnyOrder("amount", "targetDate", "progressPercent", "missing", "daysLeft"))
                .body("goal.amount", equalTo(200000f))
                .body("goal.targetDate", equalTo("2027-12-31"))
                .body("goal.progressPercent", equalTo(55f))
                .body("goal.missing", equalTo(90000f))
                .body("goal.daysLeft", equalTo(368));
    }

    @Test
    void aNewUserHasAnEmptyHistory() {
        get(owner)
                .statusCode(200)
                .body("keySet()", containsInAnyOrder("snapshots", "summary", "goal"))
                .body("snapshots", empty())
                .body("summary", nullValue())
                .body("goal", nullValue());
    }

    @Test
    void savingTodayAgainOverwritesTheTotalAndItsTypes() {
        String stocks = addItem(owner, "STOCKS", "CZK", "100");
        addItem(owner, "CASH", "CZK", "50");
        saveToday(owner).statusCode(200).body("snapshots.total", contains(150f));

        as(owner).delete("/api/portfolio/items/" + stocks).then().statusCode(200);
        addItem(owner, "CASH", "EUR", "1");
        addItem(owner, "CRYPTO", "CZK", "5");
        // What was saved does not follow the portfolio.
        get(owner).body("snapshots[0].types.type", contains("STOCKS", "CASH"));

        saveToday(owner)
                .statusCode(200)
                .body("snapshots.date", contains(TODAY))
                .body("snapshots.total", contains(80f))
                .body("snapshots[0].types.type", contains("CRYPTO", "CASH"))
                .body("snapshots[0].types.total", contains(5f, 75f));
        get(owner)
                .body("snapshots.total", contains(80f))
                .body("snapshots[0].types.type", contains("CRYPTO", "CASH"))
                .body("snapshots[0].types.total", contains(5f, 75f));
    }

    /** Every value ends in exactly half a unit, so parts rounded in any other way would give another sum. */
    @Test
    void thePartsAddUpToTheTotal() {
        euro("24.35");
        for (String type : List.of("BONDS", "CASH", "CRYPTO", "REAL_ESTATE", "STOCKS")) {
            addItem(owner, type, "EUR", "0.1");
            addItem(owner, type, "EUR", "0.3");
            addItem(owner, type, "CZK", "0.01");
        }
        JsonPath snapshot = json(saveToday(owner).statusCode(200)).setRootPath("snapshots[0]");
        assertEquals(new BigDecimal("48.80"), snapshot.getObject("total", BigDecimal.class));
        assertEquals(
                Collections.nCopies(5, new BigDecimal("9.76")), snapshot.getList("types.total", BigDecimal.class));
        assertPartsAddUp(get(owner).extract().asString());

        JsonPath portfolio = json(as(owner).get("/api/portfolio").then());
        assertEquals(portfolio.getObject("total", BigDecimal.class), snapshot.getObject("total", BigDecimal.class));
        assertEquals(portfolio.getList("types.type"), snapshot.getList("types.type"));
        assertEquals(
                portfolio.getList("types.total", BigDecimal.class), snapshot.getList("types.total", BigDecimal.class));
    }

    @Test
    void anEmptyPortfolioIsNotSaved() {
        saveToday(owner).statusCode(409);
        get(owner).body("snapshots", empty());

        String line = addItem(owner, "CASH", "CZK", "50");
        String before = saveToday(owner).statusCode(200).extract().asString();
        as(owner).delete("/api/portfolio/items/" + line).then().statusCode(200);
        saveToday(owner).statusCode(409);
        assertEquals(before, get(owner).extract().asString());
    }

    @Test
    void aPortfolioWithAMissingRateIsNotSaved() {
        addItem(owner, "STOCKS", "CZK", "100");
        addItem(owner, "CASH", "EUR", "2");
        euro(null);
        saveToday(owner).statusCode(409);
        get(owner).body("snapshots", empty());

        euro("25");
        String before = saveToday(owner)
                .statusCode(200)
                .body("snapshots[0].types.total", contains(100f, 50f))
                .extract()
                .asString();
        euro(null);
        saveToday(owner).statusCode(409);
        assertEquals(before, get(owner).extract().asString());

        // Without the rate, the total can still be typed.
        save(owner, TODAY, "151.00").statusCode(200).body("snapshots.total", contains(151f));
        saveToday(owner).statusCode(409);
        get(owner).body("snapshots.total", contains(151f));
    }

    @Test
    void aPortfolioWorthNothingIsSaved() {
        addItem(owner, "CASH", "CZK", "0");
        saveToday(owner)
                .statusCode(200)
                .body("snapshots.total", contains(0f))
                .body("snapshots[0].types.type", contains("CASH"))
                .body("summary.growthPercent", nullValue());
    }

    @Test
    void savesTheLargestAmounts() {
        euro("9999999999");
        addItem(owner, "CASH", "EUR", "9999999999.99999999");
        String saved = saveToday(owner).statusCode(200).extract().asString();
        assertTrue(saved.contains("\"total\":99999999989999999900.00,"), saved);
        assertPartsAddUp(get(owner).extract().asString());
    }

    @Test
    void addsMissingDaysByHand() {
        save(owner, "2026-12-01", "300").statusCode(200);
        save(owner, "2026-10-01", "100").statusCode(200);
        save(owner, "2026-11-01", "200")
                .statusCode(200)
                .body("snapshots.date", contains("2026-12-01", "2026-11-01", "2026-10-01"))
                .body("snapshots.change", contains(100f, 100f, null))
                .body("snapshots.changePercent", contains(50f, 100f, null))
                .body("summary.firstDate", equalTo("2026-10-01"));
    }

    @Test
    void aCorrectedTotalLosesItsTypes() {
        addItem(owner, "CASH", "CZK", "150");
        saveToday(owner).statusCode(200);
        for (String same : List.of("150", "150.0", "150.00")) {
            save(owner, TODAY, same)
                    .statusCode(200)
                    .body("snapshots.total", contains(150f))
                    .body("snapshots[0].types.total", contains(150f));
        }
        save(owner, TODAY, "150.01")
                .statusCode(200)
                .body("snapshots.total", contains(150.01f))
                .body("snapshots[0].types", empty());
        // They do not come back with the old total, only with the portfolio.
        save(owner, TODAY, "150").statusCode(200);
        get(owner).body("snapshots.total", contains(150f)).body("snapshots[0].types", empty());
        saveToday(owner).statusCode(200).body("snapshots[0].types.type", contains("CASH"));
    }

    @Test
    void deletesASnapshotWithItsTypes() {
        addItem(owner, "CASH", "CZK", "150");
        saveToday(owner).statusCode(200);
        save(owner, "2026-11-01", "100").statusCode(200);
        save(owner, "2026-10-01", "50").statusCode(200);
        delete(owner, "2026-11-01")
                .statusCode(200)
                .body("snapshots.date", contains(TODAY, "2026-10-01"))
                .body("snapshots.change", contains(100f, null));
        delete(owner, "2026-11-01").statusCode(404);
        delete(owner, TODAY).statusCode(200).body("snapshots.date", contains("2026-10-01"));
        save(owner, TODAY, "150").statusCode(200).body("snapshots[0].types", empty());
        delete(owner, TODAY).statusCode(200);
        delete(owner, "2026-10-01").statusCode(200).body("snapshots", empty()).body("summary", nullValue());
    }

    /** The import writes into the tables, so a wrong year can get there. It has to be possible to delete it. */
    @Test
    void aFutureDayCanOnlyBeDeleted() {
        save(owner, "2026-12-01", "100").statusCode(200);
        for (String date : List.of("2026-12-29", "9999-12-31")) {
            save(owner, date, "1").statusCode(400);
            delete(owner, date).statusCode(404);

            QuarkusTransaction.requiringNew().run(() -> history.getEntityManager()
                    .createNativeStatement("insert into snapshot (owner_id, date, total_czk) values (?1, ?2, 900)")
                    .setParameter(1, owner)
                    .setParameter(2, LocalDate.parse(date))
                    .execute());
            get(owner).statusCode(200).body("snapshots.date", contains(date, "2026-12-01"));
            save(owner, date, "1").statusCode(400);
            delete(stranger, date).statusCode(404);
            delete(owner, date)
                    .statusCode(200)
                    .body("snapshots.date", contains("2026-12-01"))
                    .body("summary.gain", equalTo(0f));
            delete(owner, date).statusCode(404);
        }
    }

    @Test
    void acceptsTheLimits() {
        save(owner, "0001-01-01", "0").statusCode(200);
        save(owner, "2024-02-29", "0.01").statusCode(200);
        String saved = save(owner, TODAY, "999999999999.99")
                .statusCode(200)
                .body("snapshots.date", contains(TODAY, "2024-02-29", "0001-01-01"))
                .extract()
                .asString();
        assertTrue(saved.contains("\"total\":999999999999.99,"), saved);
        saveGoal(owner, "0.01", TODAY).statusCode(200).body("goal.daysLeft", equalTo(0));
        saved = saveGoal(owner, "999999999999.99", "9999-12-31")
                .statusCode(200)
                .extract()
                .asString();
        assertTrue(saved.contains("\"amount\":999999999999.99,"), saved);
    }

    /**
     * Days that the old calendar in java.sql.Date does not have, or has elsewhere. Read many times, because the driver
     * switches to its binary format, which breaks other days, only after a few runs of a query.
     */
    @ParameterizedTest
    @ValueSource(strings = {"1000-02-28", "1582-10-10"})
    void keepsDaysOfTheOldCalendar(String date) {
        save(owner, date, "1").statusCode(200);
        for (int i = 0; i < 10; i++) {
            get(owner).statusCode(200).body("snapshots.date", contains(date));
        }
        save(owner, date, "2").statusCode(200);
        get(owner).statusCode(200).body("snapshots.date", contains(date)).body("snapshots.total", contains(2f));
        delete(owner, date).statusCode(200).body("snapshots", empty());
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "2026-02-29",
                "2026-11-31",
                "2026-1-1",
                "01.11.2026",
                "20261101",
                "yesterday",
                "2026-11-01T10:00",
                "2026-11-01T23:30:00Z",
                "2026-11-01Z",
                " 2026-11-01",
                "0000-01-01",
                "-4800-01-01",
                "-999999999-01-01",
                "+10000-01-01",
                "+999999999-12-31",
            })
    void refusesAnInvalidDate(String date) {
        save(owner, date, "1").statusCode(400);
        delete(owner, date).statusCode(400);
        get(owner).body("snapshots", empty());
    }

    @ParameterizedTest
    @MethodSource("invalidAmounts")
    void refusesAnInvalidTotal(String total) {
        save(owner, "2026-11-01", "5").statusCode(200);
        save(owner, "2026-11-01", total).statusCode(400);
        get(owner).body("snapshots.total", contains(5f));
    }

    @ParameterizedTest
    @MethodSource("invalidAmounts")
    @ValueSource(strings = {"0", "0.00", "0.001"})
    void refusesAnInvalidGoal(String amount) {
        saveGoal(owner, "5", TODAY).statusCode(200);
        saveGoal(owner, amount, "2027-12-31").statusCode(400);
        get(owner).body("goal.amount", equalTo(5f)).body("goal.targetDate", equalTo(TODAY));
    }

    static Stream<String> invalidAmounts() {
        return Stream.of(
                "-1", "-0.01", "1.001", "1000000000000", "1e2147483647", "12e2147483646", "1e500000000",
                "1e-2147483647", "1e-500000000", "\"1\"", "\"\"", "null", "true", "NaN");
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "\"2026-12-27\"",
                "\"2027-02-29\"",
                "\"31.12.2027\"",
                "\"2027-12-31T10:00\"",
                "\"2027-12-31T23:30:00Z\"",
                "\"+10000-01-01\"",
                "\"+999999999-12-31\"",
                "\"\"",
                "20000",
                "null",
            })
    void refusesAnInvalidTargetDate(String date) {
        as(owner)
                .body("{\"amount\":1,\"targetDate\":%s}".formatted(date))
                .put("/api/goal")
                .then()
                .statusCode(400);
        get(owner).body("goal", nullValue());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "null", "[]", "{", ""})
    void refusesAnInvalidBody(String body) {
        as(owner).body(body).put("/api/snapshots/2026-11-01").then().statusCode(400);
        as(owner).body(body).put("/api/goal").then().statusCode(400);
        get(owner).body("snapshots", empty()).body("goal", nullValue());
    }

    @Test
    void setsReplacesAndClearsTheGoal() {
        saveGoal(owner, "100", "2026-12-31")
                .statusCode(200)
                .body("goal.amount", equalTo(100))
                .body("goal.daysLeft", equalTo(3))
                .body("goal.progressPercent", nullValue())
                .body("goal.missing", nullValue());
        save(owner, "2026-12-01", "150").statusCode(200);
        saveGoal(owner, "300", "2027-01-01")
                .statusCode(200)
                .body("goal.amount", equalTo(300))
                .body("goal.targetDate", equalTo("2027-01-01"))
                .body("goal.progressPercent", equalTo(50f))
                .body("goal.missing", equalTo(150f));

        // A goal stays after its date.
        time("2027-01-03T11:00:00Z");
        get(owner).body("goal.daysLeft", equalTo(-2));

        for (int i = 0; i < 2; i++) {
            as(owner)
                    .delete("/api/goal")
                    .then()
                    .statusCode(200)
                    .body("goal", nullValue())
                    .body("snapshots.total", contains(150f));
        }
        get(owner).body("goal", nullValue());
    }

    /** Each time it is still the previous day in UTC. In summer Prague is two hours ahead, in winter one. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-27T23:00:00Z, 2026-12-28, 2026-12-29",
        "2026-12-31T23:30:00Z, 2027-01-01, 2027-01-02",
        "2026-03-28T23:30:00Z, 2026-03-29, 2026-03-30",
        "2026-03-29T22:30:00Z, 2026-03-30, 2026-03-31",
        "2026-10-24T22:30:00Z, 2026-10-25, 2026-10-26",
        "2026-10-25T23:30:00Z, 2026-10-26, 2026-10-27",
        "2028-02-28T23:30:00Z, 2028-02-29, 2028-03-01",
    })
    void theDayStartsAtMidnightInPrague(String now, String today, String tomorrow) {
        time(now);
        addItem(owner, "CASH", "CZK", "10");
        saveToday(owner)
                .statusCode(200)
                .body("snapshots.date", contains(today))
                .body("summary.days", equalTo(0));
        save(owner, today, "20.00").statusCode(200).body("snapshots.total", contains(20f));
        save(owner, tomorrow, "20").statusCode(400);
        saveGoal(owner, "1", tomorrow).statusCode(200).body("goal.daysLeft", equalTo(1));
        saveGoal(owner, "1", today).statusCode(200).body("goal.daysLeft", equalTo(0));
        saveGoal(owner, "1", now.substring(0, 10)).statusCode(400);
    }

    @Test
    void theLastMinuteBeforeMidnightInPragueStillBelongsToTheOldDay() {
        addItem(owner, "CASH", "CZK", "10");
        time("2026-12-28T22:59:59Z");
        saveToday(owner).statusCode(200).body("snapshots.date", contains("2026-12-28"));
        time("2026-12-28T23:00:00Z");
        saveToday(owner)
                .statusCode(200)
                .body("snapshots.date", contains("2026-12-29", "2026-12-28"))
                .body("summary.days", equalTo(1));
    }

    @Test
    void strangerHasTheirOwnHistory() {
        addItem(owner, "STOCKS", "CZK", "100");
        saveToday(owner).statusCode(200);
        save(owner, "2026-11-01", "90").statusCode(200);
        saveGoal(owner, "1000", "2027-12-31").statusCode(200);
        String before = get(owner).extract().asString();

        get(stranger).body("snapshots", empty()).body("summary", nullValue()).body("goal", nullValue());
        // The portfolio of the owner is not theirs to save.
        saveToday(stranger).statusCode(409);
        delete(stranger, TODAY).statusCode(404);
        delete(stranger, "2026-11-01").statusCode(404);
        as(stranger).delete("/api/goal").then().statusCode(200);
        assertEquals(before, get(owner).extract().asString());

        // The same days and a goal of their own.
        addItem(stranger, "CASH", "CZK", "7");
        saveToday(stranger)
                .statusCode(200)
                .body("snapshots.total", contains(7f))
                .body("snapshots[0].types.type", contains("CASH"));
        save(stranger, "2026-11-01", "5").statusCode(200).body("snapshots.total", contains(7f, 5));
        save(stranger, TODAY, "8").statusCode(200).body("snapshots.total", contains(8, 5f));
        saveGoal(stranger, "10", "2027-01-01").statusCode(200).body("goal.progressPercent", equalTo(80f));
        assertEquals(before, get(owner).extract().asString());

        delete(stranger, TODAY).statusCode(200).body("snapshots.total", contains(5f));
        as(stranger).delete("/api/goal").then().statusCode(200).body("goal", nullValue());
        assertEquals(before, get(owner).extract().asString());
    }

    /** One row whichever save is the last, with the types of the portfolio or, for a typed total, none. */
    @RepeatedTest(10)
    void savingTheSameDayInParallel() {
        addItem(owner, "STOCKS", "CZK", "100");
        addItem(owner, "CASH", "CZK", "50");
        assertEquals(ALL_OK, Parallel.run(i -> saveToday(owner).extract().statusCode()));
        get(owner).body("snapshots.total", contains(150f)).body("snapshots[0].types.total", contains(100f, 50f));

        delete(owner, TODAY).statusCode(200);
        assertEquals(
                ALL_OK,
                Parallel.run(i -> (i % 2 == 0 ? saveToday(owner) : save(owner, TODAY, "7")).extract().statusCode()));
        JsonPath day = json(get(owner)).setRootPath("snapshots[0]");
        assertEquals(1, json(get(owner)).getInt("snapshots.size()"));
        assertEquals(
                day.getFloat("total") == 7 ? List.of() : List.of("STOCKS", "CASH"), day.getList("types.type"));
    }

    @RepeatedTest(10)
    void savingADayThatIsBeingDeleted() {
        addItem(owner, "CASH", "CZK", "50");
        saveToday(owner).statusCode(200);
        List<Integer> answers = Parallel.run(i -> switch (i % 4) {
            case 0 -> delete(owner, TODAY).extract().statusCode();
            case 1 -> save(owner, TODAY, "7").extract().statusCode();
            default -> saveToday(owner).extract().statusCode();
        });
        assertTrue(List.of(200, 404).containsAll(answers), answers::toString);
        get(owner).statusCode(200);
    }

    /** The lines of both types change together with the saves, and each saved total has to fit its parts. */
    @RepeatedTest(10)
    void savingWhileThePortfolioChanges() {
        addItem(owner, "CASH", "CZK", "50");
        List<Integer> answers = Parallel.run(i -> {
            if (i % 2 == 0) {
                addItem(owner, i % 4 == 0 ? "STOCKS" : "CASH", "CZK", "1");
                return 200;
            }
            Response saved = as(owner).put("/api/snapshots/today");
            assertPartsAddUp(saved.asString());
            return saved.statusCode();
        });
        assertEquals(ALL_OK, answers);
        assertPartsAddUp(get(owner).extract().asString());
    }

    /** Each answer has to contain everything that was saved before it, so no two answers are the same. */
    @RepeatedTest(5)
    void parallelChangesAnswerWithTheCurrentHistory() {
        List<Integer> oneToCount =
                IntStream.rangeClosed(1, Parallel.COUNT).boxed().toList();
        assertEquals(
                oneToCount,
                Parallel.run(i -> save(owner, "2026-11-0" + (i + 1), "1").extract().path("snapshots.size()")));
        save(owner, "2026-10-01", "1").statusCode(200);
        assertEquals(
                oneToCount,
                Parallel.run(i -> delete(owner, "2026-11-0" + (i + 1)).extract().path("snapshots.size()")));
    }

    @RepeatedTest(5)
    void settingTheGoalInParallel() {
        assertEquals(
                ALL_OK,
                Parallel.run(i -> saveGoal(owner, "" + (i + 1), "2027-12-31").extract().statusCode()));
        assertEquals(
                ALL_OK,
                Parallel.run(i -> (i % 2 == 0 ? as(owner).delete("/api/goal").then() : saveGoal(owner, "1", TODAY))
                        .extract()
                        .statusCode()));
    }

    @Test
    void theNumberOfQueriesDoesNotGrowWithTheHistory() {
        addItem(owner, "STOCKS", "CZK", "100");
        addItem(owner, "CASH", "CZK", "50");
        for (int day = 1; day <= 5; day++) {
            time("2026-12-0" + day + "T11:00:00Z");
            saveToday(owner).statusCode(200);
        }
        Statistics statistics = sessions.getStatistics();
        statistics.setStatisticsEnabled(true);
        try {
            get(owner).body("snapshots.types.flatten().size()", equalTo(10));
            // The snapshots with their types, and the goal.
            assertEquals(2, statistics.getPrepareStatementCount());
        } finally {
            statistics.setStatisticsEnabled(false);
            statistics.clear();
        }
    }

    private static void assertPartsAddUp(String history) {
        JsonPath day = json(history).setRootPath("snapshots[0]");
        BigDecimal parts = day.getList("types.total", BigDecimal.class).stream()
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(0, day.getObject("total", BigDecimal.class).compareTo(parts), history);
    }

    private static JsonPath json(ValidatableResponse response) {
        return json(response.extract().asString());
    }

    private static JsonPath json(String body) {
        return new JsonPath(body).using(new JsonPathConfig(NumberReturnType.BIG_DECIMAL));
    }

    private static void time(String now) {
        QuarkusMock.installMockForType(Clock.fixed(Instant.parse(now), ZoneOffset.UTC), Clock.class);
    }

    /** Null when the rate is not known. The rates are shared by all users, so by all tests as well. */
    private void euro(String czk) {
        QuarkusTransaction.requiringNew().run(() -> {
            rates.deleteAll();
            if (czk != null) {
                Rate rate = new Rate();
                rate.setCurrency(Currency.EUR);
                rate.setCzk(new BigDecimal(czk));
                rate.setValidAt(Instant.parse("2026-12-22T23:00:00Z"));
                rates.persist(rate);
            }
        });
    }

    private static ValidatableResponse get(String user) {
        return as(user).get("/api/history").then();
    }

    private static ValidatableResponse saveToday(String user) {
        return as(user).put("/api/snapshots/today").then();
    }

    private static ValidatableResponse save(String user, String date, String total) {
        return as(user).body("{\"total\":%s}".formatted(total)).put("/api/snapshots/{date}", date).then();
    }

    private static ValidatableResponse delete(String user, String date) {
        return as(user).delete("/api/snapshots/{date}", date).then();
    }

    private static ValidatableResponse saveGoal(String user, String amount, String targetDate) {
        return as(user)
                .body("{\"amount\":%s,\"targetDate\":\"%s\"}".formatted(amount, targetDate))
                .put("/api/goal")
                .then();
    }

    /** Returns the id of the new line, the largest one: ids grow with time. */
    private static String addItem(String user, String type, String currency, String amount) {
        return as(user)
                .body("{\"type\":\"%s\",\"name\":\"a\",\"currency\":\"%s\",\"amount\":%s}"
                        .formatted(type, currency, amount))
                .post("/api/portfolio/items")
                .then()
                .statusCode(201)
                .extract()
                .path("types.items.id.flatten().max()");
    }
}
