package dev.kolacek.moneytracker.stock;

import dev.kolacek.moneytracker.UserText;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

/** At which prices a stock is worth buying, and its last known price. */
@Entity
@Getter
@Setter
class StockRange {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String ownerId;
    private String ticker;

    /** Only a label: nothing is converted, so any currency can be here. */
    private String currency;

    private BigDecimal expensiveAbove;
    private BigDecimal reasonableFrom;
    private BigDecimal attractiveFrom;
    private BigDecimal veryAttractiveFrom;
    private BigDecimal price;

    /** Of the price and the ranges. Without this type, java.sql.Date breaks some days before 1582-10-15. */
    @JdbcTypeCode(SqlTypes.LOCAL_DATE)
    private LocalDate date;

    private String note;

    void apply(StockRangeRequest request) {
        ticker = request.ticker();
        currency = request.currency();
        expensiveAbove = request.expensiveAbove();
        reasonableFrom = request.reasonableFrom();
        attractiveFrom = request.attractiveFrom();
        veryAttractiveFrom = request.veryAttractiveFrom();
        price = request.price();
        date = request.date();
        note = UserText.blankToNull(request.note());
    }
}
