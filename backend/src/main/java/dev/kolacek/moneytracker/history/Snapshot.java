package dev.kolacek.moneytracker.history;

import dev.kolacek.moneytracker.portfolio.PortfolioType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.MapKeyEnumerated;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.SortNatural;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

/** The value of the whole portfolio on one day. */
@Entity
@Getter
@Setter
class Snapshot {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String ownerId;

    /** Without this type, java.sql.Date breaks some days before 1582-10-15. */
    @JdbcTypeCode(SqlTypes.LOCAL_DATE)
    private LocalDate date;

    private BigDecimal totalCzk;

    /** In the order of the enum. Empty when the total was typed or imported. */
    @ElementCollection
    @CollectionTable(name = "snapshot_type", joinColumns = @JoinColumn(name = "snapshot_id"))
    @MapKeyColumn(name = "type")
    @MapKeyEnumerated(EnumType.STRING)
    @Column(name = "total_czk")
    @SortNatural
    private SortedMap<PortfolioType, BigDecimal> types = new TreeMap<>();

    void set(BigDecimal total, Map<PortfolioType, BigDecimal> parts) {
        totalCzk = total;
        types.clear();
        types.putAll(parts);
    }

    /** A typed total has no parts, but typing the same one again does not take them away. */
    void correct(BigDecimal total) {
        if (totalCzk == null || totalCzk.compareTo(total) != 0) {
            set(total, Map.of());
        }
    }
}
