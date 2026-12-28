package dev.kolacek.moneytracker.budget;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.kolacek.moneytracker.TestTokens;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.response.ValidatableResponse;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.IntFunction;
import java.util.stream.IntStream;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

@QuarkusTest
@WithTestResource(value = TestTokens.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class BudgetResourceTest {

    private static final String RENT = item("Nájem", "-1000", false, false);
    private static final int PARALLEL = 8;
    private static final List<Integer> ONE_TO_PARALLEL =
            IntStream.rangeClosed(1, PARALLEL).boxed().toList();

    /** New users for every test, so no test sees the data of another one. */
    private final String owner = "user_" + UUID.randomUUID();

    private final String stranger = "user_" + UUID.randomUUID();

    @Inject
    BudgetRepository budgets;

    @Test
    void answersLikeTheExampleInTheContract() {
        createMonth(owner, "2027-01");
        as(owner).body(budget(4, 3, "5000.00")).put("/api/budgets/2027-01").then().statusCode(200);
        addItem(owner, "2027-01", item("Výplata", "10000.00", false, true));
        addItem(owner, "2027-01", item("Spoření", "-200.00", true, false));

        get(owner, "2027-01")
                .statusCode(200)
                .body(
                        "keySet()",
                        containsInAnyOrder(
                                "key", "weeks", "weeksLeft", "balance", "result", "leftAfterPayments", "items"))
                .body("key", equalTo("2027-01"))
                .body("weeks", equalTo(4))
                .body("weeksLeft", equalTo(3))
                .body("balance", equalTo(5000f))
                .body("result", equalTo(9200f))
                .body("leftAfterPayments", equalTo(4400f))
                .body(
                        "items[0].keySet()",
                        containsInAnyOrder(
                                "id", "name", "amount", "weekly", "paid", "note", "planned", "remaining"))
                .body("items.name", contains("Výplata", "Spoření"))
                .body("items.amount", contains(10000f, -200f))
                .body("items.weekly", contains(false, true))
                .body("items.paid", contains(true, false))
                .body("items.note", contains(nullValue(), nullValue()))
                .body("items.planned", contains(10000f, -800f))
                .body("items.remaining", contains(0, -600f));
    }

    @Test
    void createsAnEmptyTemplateOnFirstUse() {
        get(owner, "template")
                .statusCode(200)
                .body("key", equalTo("template"))
                .body("weeks", equalTo(4))
                .body("weeksLeft", equalTo(4))
                .body("balance", nullValue())
                .body("leftAfterPayments", nullValue())
                .body("items", empty());
    }

    @Test
    void doesNotCreateAMonthByItself() {
        get(owner, "2027-01").statusCode(404);
        as(owner).body(budget(4, 4, "null")).put("/api/budgets/2027-01").then().statusCode(404);
        as(owner).body(RENT).post("/api/budgets/2027-01/items").then().statusCode(404);
        as(owner).get("/api/budgets").then().statusCode(200).body("", empty());
    }

    @Test
    void newMonthIsACopyOfTheTemplate() {
        as(owner).body(budget(5, 5, "null")).put("/api/budgets/template").then().statusCode(200);
        addItem(owner, "template", RENT);
        String food = "{\"name\":\"Jídlo\",\"amount\":-200,\"weekly\":true,\"paid\":false,\"note\":\"jen doma\"}";
        String foodId = addItem(owner, "template", food);

        createMonth(owner, "2027-01")
                .body("key", equalTo("2027-01"))
                .body("weeks", equalTo(5))
                .body("weeksLeft", equalTo(5))
                .body("balance", nullValue())
                .body("items.name", contains("Nájem", "Jídlo"))
                .body("items.amount", contains(-1000f, -200f))
                .body("items.weekly", contains(false, true))
                .body("items.paid", contains(false, false))
                .body("items.note", contains(null, "jen doma"));

        // From now on the two are independent.
        as(owner).delete("/api/budget-items/" + foodId).then().statusCode(200);
        as(owner).body(budget(3, 3, "null")).put("/api/budgets/template").then().statusCode(200);
        get(owner, "2027-01").body("weeks", equalTo(5)).body("items.name", contains("Nájem", "Jídlo"));
        addItem(owner, "2027-01", item("Dárek", "-300", false, false));
        get(owner, "template").body("items.name", contains("Nájem"));
    }

    @Test
    void refusesToCreateAMonthTwice() {
        addItem(owner, "template", RENT);
        createMonth(owner, "2027-01");
        as(owner).post("/api/budgets/2027-01").then().statusCode(409);
        get(owner, "2027-01").body("items.name", contains("Nájem"));
    }

    @Test
    void listsMonthsNewestFirstWithoutTheTemplate() {
        get(owner, "template").statusCode(200);
        createMonth(owner, "2027-01");
        createMonth(owner, "2027-03");
        createMonth(owner, "2026-12");
        as(owner).get("/api/budgets").then().statusCode(200).body("", contains("2027-03", "2027-01", "2026-12"));
    }

    @Test
    void updatesWeeksAndBalance() {
        createMonth(owner, "2027-01");
        as(owner)
                .body(budget(6, 0, "-999999999999.99"))
                .put("/api/budgets/2027-01")
                .then()
                .statusCode(200)
                .body("weeks", equalTo(6))
                .body("weeksLeft", equalTo(0));
        assertEquals("-999999999999.99", rawBalance());

        as(owner).body(budget(0, 0, "null")).put("/api/budgets/2027-01").then().statusCode(200);
        get(owner, "2027-01").body("weeks", equalTo(0)).body("balance", nullValue());
    }

    @Test
    void addsUpdatesAndDeletesLines() {
        createMonth(owner, "2027-01");
        String first = addItem(owner, "2027-01", RENT);
        String second = addItem(owner, "2027-01", item("Jídlo", "-200", true, false));

        as(owner)
                .body("{\"name\":\"Byt\",\"amount\":-1100.5,\"weekly\":true,\"paid\":true,\"note\":\"záloha\"}")
                .put("/api/budget-items/" + first)
                .then()
                .statusCode(200)
                .body("key", equalTo("2027-01"))
                .body("items.id", contains(first, second))
                .body("items[0].name", equalTo("Byt"))
                .body("items[0].amount", equalTo(-1100.5f))
                .body("items[0].weekly", equalTo(true))
                .body("items[0].paid", equalTo(true))
                .body("items[0].note", equalTo("záloha"))
                .body("result", equalTo(-5202f));
        get(owner, "2027-01").body("items[0].name", equalTo("Byt")).body("result", equalTo(-5202f));

        as(owner)
                .delete("/api/budget-items/" + first)
                .then()
                .statusCode(200)
                .body("items.id", contains(second))
                .body("result", equalTo(-800f));
        as(owner).delete("/api/budget-items/" + first).then().statusCode(404);

        String third = addItem(owner, "2027-01", RENT);
        get(owner, "2027-01").body("items.id", contains(second, third));
    }

    @Test
    void storesABlankNoteAsNull() {
        String blank = "{\"name\":\"Nájem\",\"amount\":-1000,\"weekly\":false,\"paid\":false,\"note\":\"  \"}";
        String id = addItem(owner, "template", blank);
        get(owner, "template").body("items[0].note", nullValue());
        as(owner)
                .body(blank)
                .put("/api/budget-items/" + id)
                .then()
                .statusCode(200)
                .body("items[0].note", nullValue());
    }

    @Test
    void ordersLinesByPositionAndAddsNewOnesAtTheEnd() {
        for (String name : List.of("a", "b", "c")) {
            addItem(owner, "template", item(name, "-1", false, false));
        }
        // Until lines can be reordered in the app, only this gives them another order than the one they were added in.
        QuarkusTransaction.requiringNew()
                .run(() -> lines("template").forEach(line -> line.setPosition(10 - line.getPosition())));
        addItem(owner, "template", item("d", "-1", false, false));
        get(owner, "template").body("items.name", contains("c", "b", "a", "d"));
    }

    @Test
    void acceptsTheLongestAllowedTexts() {
        String longest = "{\"name\":\"%s\",\"amount\":999999999999.99,\"weekly\":true,\"paid\":false,\"note\":\"%s\"}"
                .formatted("n".repeat(100), "p".repeat(500));
        addItem(owner, "template", longest);
        get(owner, "template").body("items[0].note.length()", equalTo(500));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {"0000-01", "2027-1", "2027-00", "2027-13", "2027-01-01", "+2027-01", "Template", "templates"})
    void refusesAMalformedKey(String key) {
        as(owner).get("/api/budgets/{key}", key).then().statusCode(400);
        as(owner).post("/api/budgets/{key}", key).then().statusCode(400);
        as(owner).body(budget(4, 4, "null")).put("/api/budgets/{key}", key).then().statusCode(400);
        as(owner).body(RENT).post("/api/budgets/{key}/items", key).then().statusCode(400);
    }

    @Test
    void refusesToCreateTheTemplateAsAMonth() {
        as(owner).post("/api/budgets/template").then().statusCode(400);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{\"weeks\":7,\"weeksLeft\":4,\"balance\":null}",
                "{\"weeks\":-1,\"weeksLeft\":-1,\"balance\":null}",
                "{\"weeks\":4,\"weeksLeft\":-1,\"balance\":null}",
                "{\"weeks\":4,\"weeksLeft\":5,\"balance\":null}",
                "{\"weeksLeft\":4,\"balance\":null}",
                "{\"weeks\":4,\"balance\":null}",
                "{\"weeks\":4,\"weeksLeft\":4,\"balance\":0.001}",
                "{\"weeks\":4,\"weeksLeft\":4,\"balance\":1000000000000}",
                "{\"weeks\":4,\"weeksLeft\":4,\"balance\":1e2147483647}",
                "{\"weeks\":4,\"weeksLeft\":4,\"balance\":\"\"}",
                "{\"weeks\":4,\"weeksLeft\":4,\"balance\":\"5\"}",
                "{\"weeks\":5.99,\"weeksLeft\":4,\"balance\":null}",
                "{\"weeks\":4,\"weeksLeft\":-0.9,\"balance\":null}",
                "null",
                "{",
            })
    void refusesAnInvalidBudget(String body) {
        createMonth(owner, "2027-01");
        as(owner).body(budget(5, 3, "100")).put("/api/budgets/2027-01").then().statusCode(200);
        as(owner).body(body).put("/api/budgets/2027-01").then().statusCode(400);
        get(owner, "2027-01")
                .body("weeks", equalTo(5))
                .body("weeksLeft", equalTo(3))
                .body("balance", equalTo(100f));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{\"name\":\" \",\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"a\\u0000b\",\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"\\u00a0\\u200b\\ufeff\",\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":\"a\\u0000b\"}",
                "{\"name\":\"Nájem\",\"amount\":1e2147483647,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-12e2147483646,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":\"-1\",\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1,\"weekly\":false,\"paid\":\"\",\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1.001,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1000000000000,\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"weekly\":false,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1,\"paid\":false,\"note\":null}",
                "{\"name\":\"Nájem\",\"amount\":-1,\"weekly\":false,\"note\":null}",
                "null",
            })
    void refusesAnInvalidLine(String body) {
        assertLineIsRefused(body);
    }

    @Test
    void refusesTooLongTexts() {
        assertLineIsRefused(item("n".repeat(101), "-1", false, false));
        assertLineIsRefused("{\"name\":\"Nájem\",\"amount\":-1,\"weekly\":false,\"paid\":false,\"note\":\"%s\"}"
                .formatted("p".repeat(501)));
    }

    @Test
    void templateHasNoPaidLinesNoBalanceAndAllWeeksLeft() {
        String id = addItem(owner, "template", RENT);
        String paid = item("Nájem", "-1000", false, true);
        as(owner).body(paid).post("/api/budgets/template/items").then().statusCode(400);
        as(owner).body(paid).put("/api/budget-items/" + id).then().statusCode(400);
        as(owner).body(budget(4, 4, "0")).put("/api/budgets/template").then().statusCode(400);
        as(owner).body(budget(4, 3, "null")).put("/api/budgets/template").then().statusCode(400);

        get(owner, "template")
                .body("items.paid", contains(false))
                .body("balance", nullValue())
                .body("weeksLeft", equalTo(4));
    }

    @Test
    void unknownLineIsNotFound() {
        as(owner).body(RENT).put("/api/budget-items/" + UUID.randomUUID()).then().statusCode(404);
        as(owner).delete("/api/budget-items/" + UUID.randomUUID()).then().statusCode(404);
        as(owner).delete("/api/budget-items/not-an-id").then().statusCode(404);
    }

    @Test
    void strangerDoesNotSeeTheMonths() {
        createMonth(owner, "2027-01");
        as(stranger).get("/api/budgets").then().statusCode(200).body("", empty());
        get(stranger, "2027-01").statusCode(404);
    }

    @Test
    void strangerCannotChangeTheMonth() {
        createMonth(owner, "2027-01");
        as(stranger).body(budget(1, 1, "1")).put("/api/budgets/2027-01").then().statusCode(404);
        as(stranger).body(RENT).post("/api/budgets/2027-01/items").then().statusCode(404);
        get(owner, "2027-01").body("weeks", equalTo(4)).body("balance", nullValue()).body("items", empty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"template", "2027-01"})
    void strangerCannotTouchALineByItsId(String key) {
        if (!key.equals("template")) {
            createMonth(owner, key);
        }
        String id = addItem(owner, key, RENT);
        as(stranger)
                .body(item("Cizí", "-1", false, false))
                .put("/api/budget-items/" + id)
                .then()
                .statusCode(404);
        as(stranger).delete("/api/budget-items/" + id).then().statusCode(404);
        get(owner, key).body("items.id", contains(id)).body("items.name", contains("Nájem"));
    }

    @Test
    void strangerHasTheirOwnTemplateAndMonths() {
        addItem(owner, "template", RENT);
        createMonth(owner, "2027-01");

        get(stranger, "template").statusCode(200).body("items", empty());
        as(stranger).body(budget(5, 5, "null")).put("/api/budgets/template").then().statusCode(200);
        addItem(stranger, "template", item("Jídlo", "-200", true, false));
        createMonth(stranger, "2027-01").body("weeks", equalTo(5)).body("items.name", contains("Jídlo"));

        get(owner, "template").body("weeks", equalTo(4)).body("items.name", contains("Nájem"));
        get(owner, "2027-01").body("weeks", equalTo(4)).body("items.name", contains("Nájem"));
    }

    @RepeatedTest(5)
    void firstUseInParallelLeavesOneTemplate() {
        assertEquals(
                Collections.nCopies(PARALLEL, 200),
                inParallel(i -> as(owner).get("/api/budgets/template").statusCode()));
        assertEquals(1, budgets.count("ownerId", owner));
    }

    @RepeatedTest(5)
    void creatingTheSameMonthInParallelSucceedsOnce() {
        addItem(owner, "template", RENT);
        List<Integer> expected = IntStream.range(0, PARALLEL)
                .mapToObj(i -> i == 0 ? 201 : 409)
                .toList();
        assertEquals(
                expected, inParallel(i -> as(owner).post("/api/budgets/2027-01").statusCode()));
        get(owner, "2027-01").body("items.name", contains("Nájem"));
    }

    @RepeatedTest(5)
    void deletingTheSameLineInParallelSucceedsOnce() {
        String id = addItem(owner, "template", RENT);
        List<Integer> expected = IntStream.range(0, PARALLEL)
                .mapToObj(i -> i == 0 ? 200 : 404)
                .toList();
        assertEquals(
                expected, inParallel(i -> as(owner).delete("/api/budget-items/" + id).statusCode()));
    }

    /** Each answer has to contain everything that was saved before it, so no two answers are the same. */
    @RepeatedTest(5)
    void tickingLinesInParallelAnswersWithTheCurrentBudget() {
        createMonth(owner, "2027-01");
        List<String> ids = IntStream.range(0, PARALLEL)
                .mapToObj(i -> addItem(owner, "2027-01", RENT))
                .toList();
        assertEquals(
                ONE_TO_PARALLEL,
                inParallel(i -> as(owner)
                        .body(item("Nájem", "-1000", false, true))
                        .put("/api/budget-items/" + ids.get(i))
                        .path("items.count { it.paid }")));
    }

    @RepeatedTest(5)
    void addingLinesInParallelKeepsThemInOrder() {
        get(owner, "template").statusCode(200);
        assertEquals(
                ONE_TO_PARALLEL,
                inParallel(i -> as(owner)
                        .body(RENT)
                        .post("/api/budgets/template/items")
                        .path("items.size()")));
        List<Integer> positions = QuarkusTransaction.requiringNew()
                .call(() -> lines("template").stream().map(BudgetItem::getPosition).toList());
        assertEquals(PARALLEL, Set.copyOf(positions).size(), () -> "positions " + positions);
    }

    /** Runs the request {@link #PARALLEL} times with the numbers from 0, and returns the results sorted. */
    private static List<Integer> inParallel(IntFunction<Integer> request) {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<Integer>> requests = IntStream.range(0, PARALLEL)
                    .mapToObj(i -> (Callable<Integer>) () -> request.apply(i))
                    .toList();
            return executor.invokeAll(requests).stream()
                    .map(Future::resultNow)
                    .sorted()
                    .toList();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    private void assertLineIsRefused(String body) {
        String id = addItem(owner, "template", RENT);
        as(owner).body(body).post("/api/budgets/template/items").then().statusCode(400);
        as(owner).body(body).put("/api/budget-items/" + id).then().statusCode(400);
        as(owner).delete("/api/budget-items/" + id).then().statusCode(200).body("items", empty());
    }

    /** Straight from the database; needs a transaction. */
    private List<BudgetItem> lines(String key) {
        return budgets.find("ownerId = ?1 and month is not distinct from ?2", owner, BudgetKey.toMonth(key))
                .singleResult()
                .getItems();
    }

    private String rawBalance() {
        return get(owner, "2027-01").extract().asString().replaceAll(".*\"balance\":([^,]*),.*", "$1");
    }

    private static RequestSpecification as(String user) {
        return given().auth().oauth2(TestTokens.forUser(user)).contentType(ContentType.JSON).when();
    }

    private static ValidatableResponse get(String user, String key) {
        return as(user).get("/api/budgets/" + key).then();
    }

    private static ValidatableResponse createMonth(String user, String month) {
        return as(user).post("/api/budgets/" + month).then().statusCode(201);
    }

    /** Returns the id of the new line, which is always the last one. */
    private static String addItem(String user, String key, String body) {
        return as(user)
                .body(body)
                .post("/api/budgets/" + key + "/items")
                .then()
                .statusCode(201)
                .extract()
                .path("items[-1].id");
    }

    private static String budget(int weeks, int weeksLeft, String balance) {
        return "{\"weeks\":%d,\"weeksLeft\":%d,\"balance\":%s}".formatted(weeks, weeksLeft, balance);
    }

    private static String item(String name, String amount, boolean weekly, boolean paid) {
        return "{\"name\":\"%s\",\"amount\":%s,\"weekly\":%b,\"paid\":%b,\"note\":null}"
                .formatted(name, amount, weekly, paid);
    }
}
