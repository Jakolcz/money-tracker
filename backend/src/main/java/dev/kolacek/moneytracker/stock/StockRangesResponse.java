package dev.kolacek.moneytracker.stock;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record StockRangesResponse(@NotNull List<Stock> stocks) {

    @Schema(name = "StockRangeResponse")
    record Stock(
            @NotNull UUID id,
            @NotNull String ticker,
            @NotNull String currency,
            @NotNull BigDecimal expensiveAbove,
            @NotNull BigDecimal reasonableFrom,
            @NotNull BigDecimal attractiveFrom,
            @NotNull BigDecimal veryAttractiveFrom,
            @Schema(nullable = true, required = true) BigDecimal price,
            @Schema(nullable = true, required = true) Assessment assessment,
            @NotNull LocalDate date,
            @Schema(nullable = true, required = true) String note) {}

    static StockRangesResponse of(List<StockRange> stocks) {
        return new StockRangesResponse(stocks.stream()
                .map(stock -> new Stock(
                        stock.getId(),
                        stock.getTicker(),
                        stock.getCurrency(),
                        stock.getExpensiveAbove(),
                        stock.getReasonableFrom(),
                        stock.getAttractiveFrom(),
                        stock.getVeryAttractiveFrom(),
                        stock.getPrice(),
                        Assessment.of(stock),
                        stock.getDate(),
                        stock.getNote()))
                .toList());
    }
}
