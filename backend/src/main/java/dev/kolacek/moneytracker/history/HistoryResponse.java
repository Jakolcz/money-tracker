package dev.kolacek.moneytracker.history;

import dev.kolacek.moneytracker.portfolio.PortfolioType;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.IntStream;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record HistoryResponse(
        @NotNull List<Row> snapshots,
        @Schema(nullable = true, required = true) Summary summary,
        @Schema(nullable = true, required = true) Progress goal) {

    @Schema(name = "SnapshotResponse")
    record Row(
            @NotNull LocalDate date,
            @NotNull BigDecimal total,
            @Schema(nullable = true, required = true) BigDecimal change,
            @Schema(nullable = true, required = true) BigDecimal changePercent,
            @NotNull List<Part> types) {}

    @Schema(name = "SnapshotTypeResponse")
    record Part(@NotNull PortfolioType type, @NotNull BigDecimal total) {}

    @Schema(name = "HistorySummaryResponse")
    record Summary(
            @NotNull LocalDate firstDate,
            @NotNull long days,
            @NotNull BigDecimal gain,
            @Schema(nullable = true, required = true) BigDecimal growthPercent) {}

    @Schema(name = "GoalResponse")
    record Progress(
            @NotNull BigDecimal amount,
            @NotNull LocalDate targetDate,
            @Schema(nullable = true, required = true) BigDecimal progressPercent,
            @Schema(nullable = true, required = true) BigDecimal missing,
            @NotNull long daysLeft) {}

    /** Takes the snapshots newest first. The goal is null when none is set. */
    static HistoryResponse of(List<Snapshot> snapshots, Goal goal, LocalDate today) {
        BigDecimal latest = snapshots.isEmpty() ? null : snapshots.getFirst().getTotalCzk();
        return new HistoryResponse(
                IntStream.range(0, snapshots.size())
                        .mapToObj(i -> row(snapshots.get(i), i + 1 < snapshots.size() ? snapshots.get(i + 1) : null))
                        .toList(),
                latest == null ? null : summary(snapshots.getLast(), latest, today),
                goal == null ? null : progress(goal, latest, today));
    }

    private static Row row(Snapshot snapshot, Snapshot previous) {
        Growth growth = previous == null ? null : new Growth(previous.getTotalCzk(), snapshot.getTotalCzk());
        return new Row(
                snapshot.getDate(),
                snapshot.getTotalCzk(),
                growth == null ? null : growth.gain(),
                growth == null ? null : growth.percent(),
                snapshot.getTypes().entrySet().stream()
                        .map(type -> new Part(type.getKey(), type.getValue()))
                        .toList());
    }

    private static Summary summary(Snapshot first, BigDecimal latest, LocalDate today) {
        Growth growth = new Growth(first.getTotalCzk(), latest);
        return new Summary(
                first.getDate(), ChronoUnit.DAYS.between(first.getDate(), today), growth.gain(), growth.percent());
    }

    private static Progress progress(Goal goal, BigDecimal latest, LocalDate today) {
        return new Progress(
                goal.getAmount(),
                goal.getTargetDate(),
                // Rounded down, so that 100 means reached.
                latest == null
                        ? null
                        : latest.scaleByPowerOfTen(2).divide(goal.getAmount(), 2, RoundingMode.DOWN),
                latest == null ? null : goal.getAmount().subtract(latest).max(BigDecimal.ZERO),
                ChronoUnit.DAYS.between(today, goal.getTargetDate()));
    }
}
