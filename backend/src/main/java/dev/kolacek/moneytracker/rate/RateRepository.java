package dev.kolacek.moneytracker.rate;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class RateRepository implements PanacheRepositoryBase<Rate, Currency> {

    /**
     * One statement, so that several running instances cannot replace a newer rate with an older one. The same time
     * does overwrite: the source may have corrected its number. False when the stored rate is newer.
     */
    @Transactional
    boolean store(Currency currency, Quote quote) {
        return getEntityManager()
                .createNativeStatement("insert into rate (currency, czk, valid_at) values (?1, ?2, ?3)"
                        + " on conflict (currency) do update set czk = excluded.czk, valid_at = excluded.valid_at"
                        + " where rate.valid_at <= excluded.valid_at")
                .setParameter(1, currency.name())
                .setParameter(2, quote.czk())
                .setParameter(3, quote.validAt())
                .execute()
                == 1;
    }
}
