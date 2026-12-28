package dev.kolacek.moneytracker.budget;

import java.math.BigDecimal;
import java.util.List;
import java.util.function.Function;

/** What the calculations need to know about a line. The rules are in docs/ARCHITECTURE.md. */
record BudgetLine(BigDecimal amount, boolean weekly, boolean paid) {

    BigDecimal planned(int weeks) {
        return weekly ? amount.multiply(BigDecimal.valueOf(weeks)) : amount;
    }

    BigDecimal remaining(int weeksLeft) {
        return paid ? BigDecimal.ZERO : planned(weeksLeft);
    }

    static BigDecimal result(List<BudgetLine> lines, int weeks) {
        return sum(lines, line -> line.planned(weeks));
    }

    /** Null when the balance is not known. */
    static BigDecimal leftAfterPayments(BigDecimal balance, List<BudgetLine> lines, int weeksLeft) {
        return balance == null ? null : balance.add(sum(lines, line -> line.remaining(weeksLeft)));
    }

    private static BigDecimal sum(List<BudgetLine> lines, Function<BudgetLine, BigDecimal> value) {
        return lines.stream().map(value).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
