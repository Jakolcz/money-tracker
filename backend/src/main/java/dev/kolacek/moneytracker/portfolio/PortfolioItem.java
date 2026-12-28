package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.UserText;
import dev.kolacek.moneytracker.rate.Currency;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Getter
@Setter
class PortfolioItem {

    /** Version 7 grows with time, so ordering by id gives the order in which the lines were added. */
    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String ownerId;

    @Enumerated(EnumType.STRING)
    private PortfolioType type;

    private String name;

    @Enumerated(EnumType.STRING)
    private Currency currency;

    private BigDecimal amount;
    private String note;

    @OneToMany(mappedBy = "portfolioItem")
    @OrderBy("date desc, id desc")
    private List<Purchase> purchases = new ArrayList<>();

    void apply(PortfolioItemRequest request) {
        type = request.type();
        name = request.name();
        currency = request.currency();
        amount = request.amount();
        note = UserText.blankToNull(request.note());
    }
}
