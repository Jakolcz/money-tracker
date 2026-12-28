package dev.kolacek.moneytracker.portfolio;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import dev.kolacek.moneytracker.portfolio.PortfolioLine.Bought;
import dev.kolacek.moneytracker.rate.Currency;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PortfolioLineTest {

    private static final Map<Currency, BigDecimal> RATES =
            Map.of(Currency.EUR, new BigDecimal("25.00000000"), Currency.BTC, new BigDecimal("2000000.00000000"));

    @Test
    void crownsAreWorthTheirAmountEvenWithoutRates() {
        PortfolioLine fund = line(Currency.CZK, "10000.50");
        assertAmount("10000.50", fund.quantity());
        assertAmount("10000.50", fund.value(Map.of()));
        assertNull(fund.averagePrice());
    }

    @Test
    void eurosAreTheTypedAmountPlusThePurchases() {
        PortfolioLine euros = line(Currency.EUR, "100", bought("1900", "79"), bought("1900", "79"));
        assertAmount("258", euros.quantity());
        assertAmount("6450", euros.value(RATES));
        assertAmount("24.05", euros.averagePrice());
    }

    @Test
    void bitcoinCanBeTypedAndBought() {
        PortfolioLine bitcoin = line(Currency.BTC, "0.5", bought("150000", "0.1"), bought("50000", "0.02500001"));
        assertAmount("0.62500001", bitcoin.quantity());
        assertAmount("1250000.02", bitcoin.value(RATES));
        assertAmount("1599999.87", bitcoin.averagePrice());
    }

    @Test
    void averagePriceIgnoresTheTypedAmount() {
        assertAmount("30", line(Currency.EUR, "1000", bought("300", "10")).averagePrice());
        assertNull(line(Currency.EUR, "1000").averagePrice());
    }

    @Test
    void halvesAreRoundedUp() {
        assertAmount("0.01", line(Currency.EUR, "0.0002").value(RATES));
        assertAmount("0", line(Currency.EUR, "0.00019999").value(RATES));
        assertAmount("0.13", line(Currency.EUR, "0", bought("1", "8")).averagePrice());
        assertEquals(new BigDecimal("0.3"), share("1", "400"));
    }

    @Test
    void withoutARateThereIsNoValueButAQuantity() {
        PortfolioLine euros = line(Currency.EUR, "100", bought("250", "10"));
        Map<Currency, BigDecimal> onlyBitcoin = Map.of(Currency.BTC, BigDecimal.TEN);
        assertNull(euros.value(onlyBitcoin));
        assertAmount("110", euros.quantity());
        assertAmount("25", euros.averagePrice());
    }

    @Test
    void totalAddsUpTheValues() {
        assertAmount("0", PortfolioLine.total(List.of()));
        assertAmount("16450", PortfolioLine.total(List.of(new BigDecimal("10000"), new BigDecimal("6450.00"))));
    }

    @Test
    void oneUnknownValueMeansNoTotal() {
        assertNull(PortfolioLine.total(Arrays.asList(BigDecimal.TEN, null, BigDecimal.ONE)));
    }

    @Test
    void shareIsAPercentageWithOneDecimal() {
        assertEquals(new BigDecimal("60.8"), share("10000", "16450"));
        assertEquals(new BigDecimal("39.2"), share("6450", "16450"));
        assertEquals(new BigDecimal("100.0"), share("5", "5"));
        assertEquals(new BigDecimal("0.0"), share("0", "5"));
    }

    @Test
    void thereIsNoShareOfNothing() {
        assertNull(share("0", "0.00"));
        assertNull(PortfolioLine.share(BigDecimal.TEN, null));
        assertNull(PortfolioLine.share(null, null));
    }

    private static BigDecimal share(String part, String total) {
        return PortfolioLine.share(new BigDecimal(part), new BigDecimal(total));
    }

    private static PortfolioLine line(Currency currency, String amount, Bought... purchases) {
        return new PortfolioLine(currency, new BigDecimal(amount), List.of(purchases));
    }

    private static Bought bought(String czk, String quantity) {
        return new Bought(new BigDecimal(czk), new BigDecimal(quantity));
    }

    /** By value: 600 and 600.00 are the same amount. */
    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> expected + " expected, got " + actual);
    }
}
