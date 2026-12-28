package dev.kolacek.moneytracker.history;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import dev.kolacek.moneytracker.history.HistoryResponse.Progress;
import dev.kolacek.moneytracker.history.HistoryResponse.Row;
import dev.kolacek.moneytracker.history.HistoryResponse.Summary;
import dev.kolacek.moneytracker.portfolio.PortfolioType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class HistoryResponseTest {

    private static final LocalDate TODAY = LocalDate.parse("2026-12-28");

    @Test
    void withoutSnapshotsThereIsNoSummary() {
        HistoryResponse history = HistoryResponse.of(List.of(), null, TODAY);
        assertEquals(List.of(), history.snapshots());
        assertNull(history.summary());
        assertNull(history.goal());
    }

    @Test
    void withoutSnapshotsAGoalHasNoProgress() {
        Progress goal = HistoryResponse.of(List.of(), goal("200000", "2027-12-31"), TODAY).goal();
        assertAmount("200000", goal.amount());
        assertNull(goal.progressPercent());
        assertNull(goal.missing());
        assertEquals(368, goal.daysLeft());
    }

    @Test
    void theFirstSnapshotHasNothingToCompareWith() {
        HistoryResponse history = HistoryResponse.of(List.of(snapshot("2026-12-01", "500")), null, TODAY);
        Row row = history.snapshots().getFirst();
        assertAmount("500", row.total());
        assertNull(row.change());
        assertNull(row.changePercent());

        Summary summary = history.summary();
        assertEquals(LocalDate.parse("2026-12-01"), summary.firstDate());
        assertEquals(27, summary.days());
        assertAmount("0", summary.gain());
        assertEquals(new BigDecimal("0.00"), summary.growthPercent());
    }

    @Test
    void everySnapshotIsComparedWithThePreviousOneAndTheLatestWithTheFirst() {
        HistoryResponse history = HistoryResponse.of(
                List.of(
                        snapshot("2026-12-28", "110000"),
                        snapshot("2026-11-30", "100000"),
                        snapshot("2026-10-31", "160000"),
                        snapshot("2026-10-01", "80000")),
                null,
                TODAY);
        assertRow("10000", "10.00", history.snapshots().get(0));
        assertRow("-60000", "-37.50", history.snapshots().get(1));
        assertRow("80000", "100.00", history.snapshots().get(2));
        assertAmount("30000", history.summary().gain());
        assertEquals(new BigDecimal("37.50"), history.summary().growthPercent());
    }

    @Test
    void thereIsNoGrowthFromNothingInPercent() {
        HistoryResponse history = HistoryResponse.of(
                List.of(snapshot("2026-12-02", "5"), snapshot("2026-12-01", "0.00")), null, TODAY);
        assertAmount("5", history.snapshots().getFirst().change());
        assertNull(history.snapshots().getFirst().changePercent());
        assertAmount("5", history.summary().gain());
        assertNull(history.summary().growthPercent());
    }

    @Test
    void growthDownToNothingIsAHundredPercentLess() {
        assertEquals(new BigDecimal("-100.00"), percent("5", "0"));
    }

    @ParameterizedTest
    @CsvSource({
        // Exactly half a unit goes away from zero.
        "20000, 20001, 0.01",
        "20000, 19999, -0.01",
        "20000, 20005, 0.03",
        "3, 4, 33.33",
        "3, 5, 66.67",
        "0.01, 999999999999.99, 9999999999999800.00",
    })
    void growthHasTwoDecimals(String from, String to, String percent) {
        assertEquals(new BigDecimal(percent), percent(from, to));
    }

    @ParameterizedTest
    @CsvSource({
        "0, 0.00, 200000",
        "110000, 55.00, 90000",
        // Not a hundred until it is reached.
        "199999.99, 99.99, 0.01",
        "200000, 100.00, 0",
        "300000.02, 150.00, 0",
    })
    void progressIsRoundedDownAndNothingIsMissingOnceTheGoalIsReached(String total, String percent, String missing) {
        Progress goal = HistoryResponse.of(
                        List.of(snapshot("2026-12-28", total), snapshot("2026-12-01", "1")),
                        goal("200000", "2027-12-31"),
                        TODAY)
                .goal();
        assertEquals(new BigDecimal(percent), goal.progressPercent());
        assertAmount(missing, goal.missing());
    }

    @ParameterizedTest
    @CsvSource({
        "2026-12-28, 2026-12-28, 0",
        "2026-12-27, 2026-12-28, 1",
        // Over a day with 23 hours and one with 25.
        "2026-03-28, 2026-03-30, 2",
        "2026-10-24, 2026-10-26, 2",
        "2027-02-28, 2027-03-01, 1",
        "2028-02-28, 2028-03-01, 2",
        "2028-02-29, 2029-02-28, 365",
        "2027-12-31, 2028-12-31, 366",
    })
    void countsDays(String from, String to, long days) {
        LocalDate start = LocalDate.parse(from);
        LocalDate end = LocalDate.parse(to);
        assertEquals(days, HistoryResponse.of(List.of(snapshot(from, "1")), null, end).summary().days());
        assertEquals(days, HistoryResponse.of(List.of(), goal("1", to), start).goal().daysLeft());
        assertEquals(-days, HistoryResponse.of(List.of(), goal("1", from), end).goal().daysLeft());
    }

    @Test
    void typesKeepTheOrderOfThePortfolio() {
        Snapshot snapshot = snapshot("2026-12-28", "6");
        snapshot.set(
                new BigDecimal("6"),
                Map.of(
                        PortfolioType.BONDS, new BigDecimal("1"),
                        PortfolioType.CASH, new BigDecimal("2"),
                        PortfolioType.STOCKS, new BigDecimal("3")));
        assertEquals(
                List.of(PortfolioType.STOCKS, PortfolioType.CASH, PortfolioType.BONDS),
                HistoryResponse.of(List.of(snapshot), null, TODAY).snapshots().getFirst().types().stream()
                        .map(HistoryResponse.Part::type)
                        .toList());
    }

    private static Snapshot snapshot(String date, String total) {
        Snapshot snapshot = new Snapshot();
        snapshot.setDate(LocalDate.parse(date));
        snapshot.correct(new BigDecimal(total));
        return snapshot;
    }

    private static Goal goal(String amount, String targetDate) {
        Goal goal = new Goal();
        goal.setAmount(new BigDecimal(amount));
        goal.setTargetDate(LocalDate.parse(targetDate));
        return goal;
    }

    private static BigDecimal percent(String from, String to) {
        return new Growth(new BigDecimal(from), new BigDecimal(to)).percent();
    }

    private static void assertRow(String change, String percent, Row row) {
        assertAmount(change, row.change());
        assertEquals(new BigDecimal(percent), row.changePercent());
    }

    /** By value: 600 and 600.00 are the same amount. */
    private static void assertAmount(String expected, BigDecimal actual) {
        assertNotNull(actual);
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> expected + " expected, got " + actual);
    }
}
