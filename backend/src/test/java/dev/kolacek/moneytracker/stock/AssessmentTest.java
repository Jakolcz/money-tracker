package dev.kolacek.moneytracker.stock;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class AssessmentTest {

    /** Just above, at and just below each limit. */
    @ParameterizedTest
    @CsvSource({
        "999999999999.99, EXPENSIVE",
        "200.01, EXPENSIVE",
        "200.00, REASONABLE",
        "200, REASONABLE",
        "199.99, REASONABLE",
        "180.01, REASONABLE",
        "180.00, REASONABLE",
        "179.99, ATTRACTIVE",
        "160.01, ATTRACTIVE",
        "160.00, ATTRACTIVE",
        "159.99, VERY_ATTRACTIVE",
        "140.01, VERY_ATTRACTIVE",
        "140.00, VERY_ATTRACTIVE",
        "139.99, INVESTIGATE",
        "0.01, INVESTIGATE",
    })
    void saysInWhichRangeThePriceIs(BigDecimal price, Assessment expected) {
        assertEquals(expected, Assessment.of(stock(price)));
    }

    @Test
    void withoutAPriceThereIsNone() {
        assertNull(Assessment.of(stock(null)));
    }

    private static StockRange stock(BigDecimal price) {
        StockRange stock = new StockRange();
        stock.setExpensiveAbove(new BigDecimal("200.00"));
        stock.setReasonableFrom(new BigDecimal("180.00"));
        stock.setAttractiveFrom(new BigDecimal("160.00"));
        stock.setVeryAttractiveFrom(new BigDecimal("140.00"));
        stock.setPrice(price);
        return stock;
    }
}
