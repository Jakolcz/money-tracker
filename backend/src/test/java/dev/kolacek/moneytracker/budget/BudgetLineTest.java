package dev.kolacek.moneytracker.budget;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class BudgetLineTest {

    private static final BigDecimal BALANCE = new BigDecimal("5000.00");

    @Test
    void oneOffLineIgnoresTheWeeks() {
        BudgetLine rent = line("-1000.00", false, false);
        assertAmount("-1000", rent.planned(4));
        assertAmount("-1000", rent.remaining(3));
    }

    @Test
    void weeklyLineIsPlannedForAllWeeksAndRemainsForTheWeeksLeft() {
        BudgetLine food = line("-200.50", true, false);
        assertAmount("-802", food.planned(4));
        assertAmount("-601.50", food.remaining(3));
    }

    @Test
    void paidLineStaysPlannedAndNothingRemains() {
        assertAmount("-1000", line("-1000.00", false, true).planned(4));
        assertAmount("0", line("-1000.00", false, true).remaining(3));
        assertAmount("0", line("-200.00", true, true).remaining(3));
    }

    @Test
    void nothingRemainsOfAWeeklyLineInTheLastWeek() {
        assertAmount("0", line("-200.00", true, false).remaining(0));
        assertAmount("-1000", line("-1000.00", false, false).remaining(0));
    }

    @Test
    void unpaidIncomeIsStillExpected() {
        List<BudgetLine> lines = List.of(line("10000.00", false, false), line("-1000.00", false, false));
        assertAmount("9000", BudgetLine.result(lines, 4));
        assertAmount("14000", BudgetLine.leftAfterPayments(BALANCE, lines, 4));
    }

    @Test
    void withoutABalanceNothingIsKnownAboutWhatIsLeft() {
        assertNull(BudgetLine.leftAfterPayments(null, List.of(line("-1000.00", false, false)), 4));
    }

    @Test
    void emptyBudgetLeavesTheBalance() {
        assertAmount("0", BudgetLine.result(List.of(), 4));
        assertAmount("5000", BudgetLine.leftAfterPayments(BALANCE, List.of(), 4));
    }

    /** The example from the contract in plans/003-budget/01-budget-api.md. */
    @Test
    void matchesTheExampleInTheContract() {
        BudgetLine salary = line("10000.00", false, true);
        BudgetLine savings = line("-200.00", true, false);
        assertAmount("10000", salary.planned(4));
        assertAmount("0", salary.remaining(3));
        assertAmount("-800", savings.planned(4));
        assertAmount("-600", savings.remaining(3));
        assertAmount("9200", BudgetLine.result(List.of(salary, savings), 4));
        assertAmount("4400", BudgetLine.leftAfterPayments(BALANCE, List.of(salary, savings), 3));
    }

    private static BudgetLine line(String amount, boolean weekly, boolean paid) {
        return new BudgetLine(new BigDecimal(amount), weekly, paid);
    }

    /** By value: 600 and 600.00 are the same amount. */
    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> expected + " expected, got " + actual);
    }
}
