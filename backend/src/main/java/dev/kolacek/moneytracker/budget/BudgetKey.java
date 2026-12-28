package dev.kolacek.moneytracker.budget;

import java.time.LocalDate;
import java.time.YearMonth;

/** The key in the API: {@code template} or a month. In the database it is null or the first day of the month. */
final class BudgetKey {

    // Postgres has no year 0: it would come back as year 1.
    static final String MONTH = "(?!0000)\\d{4}-(0[1-9]|1[0-2])";
    static final String ANY = "template|" + MONTH;

    private BudgetKey() {}

    static LocalDate toMonth(String key) {
        return key.equals("template") ? null : YearMonth.parse(key).atDay(1);
    }

    static String of(LocalDate month) {
        return month == null ? "template" : YearMonth.from(month).toString();
    }
}
