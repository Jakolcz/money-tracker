package dev.kolacek.moneytracker.portfolio;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

@Entity
@Getter
@Setter
class Purchase {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    private PortfolioItem portfolioItem;

    /** Without this type, java.sql.Date breaks some days before 1582-10-15. */
    @JdbcTypeCode(SqlTypes.LOCAL_DATE)
    private LocalDate date;

    private BigDecimal czk;
    private BigDecimal quantity;
}
