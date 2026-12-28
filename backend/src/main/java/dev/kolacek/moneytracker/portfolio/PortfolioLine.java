package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.rate.Currency;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;

/** What the calculations need to know about a line. The rules are in docs/ARCHITECTURE.md. */
record PortfolioLine(Currency currency, BigDecimal amount, List<Bought> purchases) {

    record Bought(BigDecimal czk, BigDecimal quantity) {}

    BigDecimal quantity() {
        return amount.add(sum(purchases, Bought::quantity));
    }

    /** Null when the rate is not known. */
    BigDecimal value(Map<Currency, BigDecimal> rates) {
        BigDecimal rate = currency == Currency.CZK ? BigDecimal.ONE : rates.get(currency);
        return rate == null ? null : quantity().multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }

    /** CZK per unit, null without purchases. */
    BigDecimal averagePrice() {
        return purchases.isEmpty()
                ? null
                : sum(purchases, Bought::czk).divide(sum(purchases, Bought::quantity), 2, RoundingMode.HALF_UP);
    }

    /** Null as soon as one value is not known: a total that silently skips a line is worse than none. */
    static BigDecimal total(List<BigDecimal> values) {
        return values.stream().anyMatch(Objects::isNull) ? null : sum(values, Function.identity());
    }

    /** In percent, null when there is no total to compare with. */
    static BigDecimal share(BigDecimal part, BigDecimal total) {
        return total == null || total.signum() == 0
                ? null
                : part.scaleByPowerOfTen(2).divide(total, 1, RoundingMode.HALF_UP);
    }

    private static <T> BigDecimal sum(List<T> parts, Function<T, BigDecimal> value) {
        return parts.stream().map(value).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
