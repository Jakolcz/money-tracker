package dev.kolacek.moneytracker.portfolio;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
class PortfolioRepository implements PanacheRepositoryBase<PortfolioItem, UUID> {

    /**
     * Call this first in every change. Changes of one portfolio then wait for each other until the end of the
     * transaction, and later queries see what the previous change saved. There is no row to lock instead: a portfolio is
     * only the lines of one owner.
     */
    void lock(String ownerId) {
        getEntityManager()
                .createNativeQuery("select 1 from pg_advisory_xact_lock(hashtextextended(?1, 0))", Integer.class)
                .setParameter(1, ownerId)
                .getSingleResult();
    }

    /** With their purchases, in one query, so that a change at the same time is either in the answer or not. */
    List<PortfolioItem> items(String ownerId) {
        return list("from PortfolioItem i left join fetch i.purchases where i.ownerId = ?1 order by i.id", ownerId);
    }

    Optional<PortfolioItem> item(String ownerId, UUID id) {
        return find("ownerId = ?1 and id = ?2", ownerId, id).firstResultOptional();
    }

    /** False when there is no such line. The database deletes its purchases. */
    boolean deleteItem(String ownerId, UUID id) {
        return delete("ownerId = ?1 and id = ?2", ownerId, id) == 1;
    }

    /** False when there is no such purchase. It belongs to the owner of its line. */
    boolean deletePurchase(String ownerId, UUID id) {
        return getEntityManager()
                        .createStatement("delete from Purchase where id = ?1"
                                + " and portfolioItem.id in (select i.id from PortfolioItem i where i.ownerId = ?2)")
                        .setParameter(1, id)
                        .setParameter(2, ownerId)
                        .execute()
                == 1;
    }
}
