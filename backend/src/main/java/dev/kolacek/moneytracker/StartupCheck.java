package dev.kolacek.moneytracker;

import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import java.util.List;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@ApplicationScoped
class StartupCheck {

    /** Without origins Quarkus would start and refuse every call from the frontend. Asking for them here stops it. */
    void requireOrigins(
            @Observes StartupEvent event, @ConfigProperty(name = "quarkus.http.cors.origins") List<String> origins) {}
}
