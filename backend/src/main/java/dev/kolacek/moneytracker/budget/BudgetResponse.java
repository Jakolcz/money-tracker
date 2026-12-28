package dev.kolacek.moneytracker.budget;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record BudgetResponse(
        @NotNull String key,
        @NotNull int weeks,
        @NotNull int weeksLeft,
        @Schema(nullable = true, required = true) BigDecimal balance,
        @NotNull BigDecimal result,
        @Schema(nullable = true, required = true) BigDecimal leftAfterPayments,
        @NotNull List<Item> items) {

    @Schema(name = "BudgetItemResponse")
    record Item(
            @NotNull UUID id,
            @NotNull String name,
            @NotNull BigDecimal amount,
            @NotNull boolean weekly,
            @NotNull boolean paid,
            @Schema(nullable = true, required = true) String note,
            @NotNull BigDecimal planned,
            @NotNull BigDecimal remaining) {}

    static BudgetResponse of(Budget budget) {
        int weeks = budget.getWeeks();
        int weeksLeft = budget.getWeeksLeft();
        List<BudgetLine> lines = budget.getItems().stream().map(BudgetResponse::line).toList();
        return new BudgetResponse(
                BudgetKey.of(budget.getMonth()),
                weeks,
                weeksLeft,
                budget.getBalance(),
                BudgetLine.result(lines, weeks),
                BudgetLine.leftAfterPayments(budget.getBalance(), lines, weeksLeft),
                budget.getItems().stream()
                        .map(item -> new Item(
                                item.getId(),
                                item.getName(),
                                item.getAmount(),
                                item.isWeekly(),
                                item.isPaid(),
                                item.getNote(),
                                line(item).planned(weeks),
                                line(item).remaining(weeksLeft)))
                        .toList());
    }

    private static BudgetLine line(BudgetItem item) {
        return new BudgetLine(item.getAmount(), item.isWeekly(), item.isPaid());
    }
}
