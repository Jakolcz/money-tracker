package dev.kolacek.moneytracker.stock;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
class StockRangeRepository implements PanacheRepositoryBase<StockRange, UUID> {

    List<StockRange> stocks(String ownerId) {
        return list("ownerId = ?1 order by ticker", ownerId);
    }

    Optional<StockRange> stock(String ownerId, UUID id) {
        return find("ownerId = ?1 and id = ?2", ownerId, id).firstResultOptional();
    }

    Optional<StockRange> stock(String ownerId, String ticker) {
        return find("ownerId = ?1 and ticker = ?2", ownerId, ticker).firstResultOptional();
    }

    /** False when there is no such stock. */
    boolean deleteStock(String ownerId, UUID id) {
        return delete("ownerId = ?1 and id = ?2", ownerId, id) == 1;
    }
}
