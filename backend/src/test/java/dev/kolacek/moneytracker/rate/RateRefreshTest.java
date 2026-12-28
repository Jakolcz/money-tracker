package dev.kolacek.moneytracker.rate;

import static dev.kolacek.moneytracker.rate.FakeSources.json;
import static dev.kolacek.moneytracker.rate.FakeSources.sample;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.kolacek.moneytracker.Parallel;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.scheduler.Scheduler;
import io.quarkus.test.junit.QuarkusTest;
import io.vertx.core.Handler;
import io.vertx.ext.web.RoutingContext;
import jakarta.inject.Inject;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.logging.LogRecord;
import java.util.logging.Logger;
import java.util.logging.SimpleFormatter;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

/** The time limit is for a call that never ends, which would otherwise hang the build. */
@QuarkusTest
@Timeout(10)
class RateRefreshTest {

    private static final String CNB = sample("cnb.json");
    private static final String COINMATE = sample("coinmate.json");
    private static final String EURO_AMOUNT = "\"amount\":1,\"currencyCode\":\"EUR\"";

    /** Midnight in Prague at the start of the day in the sample. */
    private static final String EURO = "25.00000000 at 2026-12-22T23:00:00Z";

    private static final String BITCOIN = "2000000.00000000 at 2026-12-23T04:26:40Z";
    private static final String OLD = "10.00000000 at 2026-12-01T00:00:00Z";

    @Inject
    RateRefresh refresh;

    @Inject
    RateRepository rates;

    @Inject
    FakeSources sources;

    @Inject
    Scheduler scheduler;

    @BeforeEach
    void startWithoutRates() {
        QuarkusTransaction.requiringNew().run(rates::deleteAll);
        sources.cnb(json(CNB));
        sources.coinmate(json(COINMATE));
    }

    @Test
    void doesNotRunByItselfInTests() {
        assertFalse(scheduler.isRunning());
    }

    @Test
    void storesTheAnswersOfBothSources() {
        assertEquals(List.of(), refreshAll());
        assertEquals(EURO, stored(Currency.EUR));
        assertEquals(BITCOIN, stored(Currency.BTC));
    }

    @Test
    void dividesThePriceByTheNumberOfUnits() {
        sources.cnb(json(CNB.replace(EURO_AMOUNT, "\"amount\":100,\"currencyCode\":\"EUR\"")));
        assertEquals(List.of(), refreshAll());
        assertEquals("0.25000000 at 2026-12-22T23:00:00Z", stored(Currency.EUR));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void aProblemWithTheEuroKeepsItsOldRateAndTheOtherSourceWorks(String problem, Handler<RoutingContext> answer) {
        sources.cnb(answer);
        assertOnlyTheOtherChanges(Currency.EUR, Currency.BTC, BITCOIN);
    }

    static Stream<Arguments> aProblemWithTheEuroKeepsItsOldRateAndTheOtherSourceWorks() {
        return Stream.concat(
                unusableAnswers(),
                Stream.of(
                        changed(CNB, "\"EUR\"", "\"EUX\""),
                        changed(CNB, "25.000", "0"),
                        changed(CNB, "25.000", "-25"),
                        changed(CNB, "25.000", "null"),
                        changed(CNB, "25.000", "\"\""),
                        changed(CNB, "25.000", "1e2147483647"),
                        changed(CNB, EURO_AMOUNT, "\"amount\":0,\"currencyCode\":\"EUR\""),
                        changed(CNB, EURO_AMOUNT, "\"currencyCode\":\"EUR\""),
                        changed(CNB, "2026-12-23", "2999-12-31"),
                        changed(CNB, "\"validFor\":\"2026-12-23\",", ""),
                        changed(CNB, "}]}", ""),
                        Arguments.of("no lines", json("{\"rates\":[]}"))));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void aProblemWithBitcoinKeepsItsOldRateAndTheOtherSourceWorks(String problem, Handler<RoutingContext> answer) {
        sources.coinmate(answer);
        assertOnlyTheOtherChanges(Currency.BTC, Currency.EUR, EURO);
    }

    static Stream<Arguments> aProblemWithBitcoinKeepsItsOldRateAndTheOtherSourceWorks() {
        return Stream.concat(
                unusableAnswers(),
                Stream.of(
                        changed(COINMATE, "\"error\":false", "\"error\":true"),
                        changed(COINMATE, "\"error\":false,", ""),
                        changed(COINMATE, "\"last\":2000000,", ""),
                        changed(COINMATE, "\"last\":2000000", "\"last\":0"),
                        changed(COINMATE, "\"last\":2000000", "\"last\":-1"),
                        changed(COINMATE, "\"last\":2000000", "\"last\":1e2147483647"),
                        // Milliseconds instead of seconds.
                        changed(COINMATE, "1798000000", "1798000000000"),
                        changed(COINMATE, ",\"timestamp\":1798000000", ""),
                        changed(COINMATE, "\"TRADING\"}}", ""),
                        Arguments.of(
                                "unknown pair",
                                json("{\"error\":true,\"errorMessage\":\"Currency pair not found.\",\"data\":null}"))));
    }

    private static Stream<Arguments> unusableAnswers() {
        return Stream.of(
                Arguments.of("status 500", FakeSources.status(500)),
                Arguments.of("status 404", FakeSources.status(404)),
                Arguments.of("status 204", FakeSources.status(204)),
                Arguments.of("status 302", FakeSources.status(302)),
                Arguments.of("empty object", json("{}")),
                Arguments.of("null", json("null")),
                Arguments.of("empty body", json("")),
                Arguments.of("web page", json("<html></html>")),
                Arguments.of("broken connection", FakeSources.brokenConnection()),
                Arguments.of("no answer", FakeSources.silence()),
                Arguments.of("half an answer", FakeSources.halfAnAnswer()),
                Arguments.of("a drip without an end", FakeSources.drip()),
                Arguments.of("a flood without an end", FakeSources.flood()));
    }

    /** Otherwise the rest of an endless answer would keep coming in and fill the memory. */
    @Test
    void hangsUpWhenTheTimeIsUp() throws Exception {
        CompletableFuture<Void> hungUp = new CompletableFuture<>();
        sources.coinmate(call -> {
            call.response().closeHandler(closed -> hungUp.complete(null));
            FakeSources.flood().handle(call);
        });
        refresh.bitcoin();
        hungUp.get(1, TimeUnit.SECONDS);
    }

    @ParameterizedTest
    @ValueSource(strings = {"<html></html>", "{\"rates\":[{\"validFor\":"})
    void saysWhenTheAnswerIsNotJson(String body) {
        sources.cnb(json(body));
        String warning = refreshAll().getFirst();
        assertTrue(warning.contains("cause: tools.jackson"), warning);
    }

    @Test
    void warnsWhenASourceGoesBackInTime() {
        store("2026-12-24T00:00:00Z", "20");
        assertEquals(
                List.of("WARN EUR rate of 2026-12-22T23:00:00Z is older than the stored one, which stays"),
                refreshAll());
        assertEquals("20.00000000 at 2026-12-24T00:00:00Z", stored(Currency.EUR));
    }

    @Test
    void doesNotReplaceARateWithAnOlderOne() {
        store("2026-12-02T00:00:00Z", "20");
        store("2026-12-01T00:00:00Z", "10");
        assertEquals("20.00000000 at 2026-12-02T00:00:00Z", stored(Currency.EUR));
        store("2026-12-03T00:00:00Z", "30");
        assertEquals("30.00000000 at 2026-12-03T00:00:00Z", stored(Currency.EUR));
    }

    @Test
    void takesACorrectedRateOfTheSameTime() {
        store("2026-12-01T00:00:00Z", "10");
        store("2026-12-01T00:00:00Z", "11");
        assertEquals("11.00000000 at 2026-12-01T00:00:00Z", stored(Currency.EUR));
    }

    /** Several instances of the app do this. */
    @RepeatedTest(5)
    void parallelRefreshesLeaveTheNewestRate() {
        Parallel.run(i -> {
            store("2026-12-0%dT00:00:00Z".formatted(Parallel.COUNT - i), String.valueOf(Parallel.COUNT - i));
            return i;
        });
        assertEquals("8.00000000 at 2026-12-08T00:00:00Z", stored(Currency.EUR));
    }

    private void assertOnlyTheOtherChanges(Currency broken, Currency other, String expected) {
        rates.store(broken, new Quote(BigDecimal.TEN, Instant.parse("2026-12-01T00:00:00Z")));
        List<String> warnings = refreshAll();
        assertEquals(OLD, stored(broken));
        assertEquals(expected, stored(other));
        assertEquals(1, warnings.size(), warnings::toString);
        assertTrue(warnings.getFirst().startsWith("WARN " + broken), warnings::toString);
    }

    /** Returns what was logged. */
    private List<String> refreshAll() {
        List<String> messages = Collections.synchronizedList(new ArrayList<>());
        // Vert.x has a Handler too.
        var handler = new java.util.logging.Handler() {
            @Override
            public void publish(LogRecord message) {
                messages.add(message.getLevel() + " " + new SimpleFormatter().formatMessage(message));
            }

            @Override
            public void flush() {}

            @Override
            public void close() {}
        };
        Logger logger = Logger.getLogger(RateRefresh.class.getName());
        logger.addHandler(handler);
        try {
            refresh.euro();
            refresh.bitcoin();
        } finally {
            logger.removeHandler(handler);
        }
        return messages;
    }

    private void store(String validAt, String czk) {
        rates.store(Currency.EUR, new Quote(new BigDecimal(czk), Instant.parse(validAt)));
    }

    private String stored(Currency currency) {
        Rate rate = QuarkusTransaction.requiringNew().call(() -> rates.findById(currency));
        return rate == null ? null : rate.getCzk() + " at " + rate.getValidAt();
    }

    private static Arguments changed(String sample, String from, String to) {
        if (!sample.contains(from)) {
            throw new IllegalArgumentException(from + " is not in the sample");
        }
        return Arguments.of(from + " → " + to, json(sample.replace(from, to)));
    }
}
