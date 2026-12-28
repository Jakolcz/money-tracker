package dev.kolacek.moneytracker.history;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
class HistoryRepository implements PanacheRepositoryBase<Snapshot, UUID> {

    /** Newest first, with their types, in one query, which never mixes the state before and after a change. */
    List<Snapshot> snapshots(String ownerId) {
        return list("from Snapshot s left join fetch s.types where s.ownerId = ?1 order by s.date desc", ownerId);
    }

    Optional<Snapshot> snapshot(String ownerId, LocalDate date) {
        return find("ownerId = ?1 and date = ?2", ownerId, date).firstResultOptional();
    }

    /** False when there is no such snapshot. */
    boolean deleteSnapshot(String ownerId, LocalDate date) {
        return delete("ownerId = ?1 and date = ?2", ownerId, date) == 1;
    }

    /** Null when none is set. */
    Goal goal(String ownerId) {
        return getEntityManager().find(Goal.class, ownerId);
    }
}
