package dev.kolacek.moneytracker.rate;

import io.vertx.core.http.HttpClientOptions;
import jakarta.ws.rs.ext.ContextResolver;
import jakarta.ws.rs.ext.Provider;
import java.util.concurrent.TimeUnit;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/** The read timeout ends with the first byte of the answer. Without this one, half an answer would hang for ever. */
@Provider
class IdleTimeout implements ContextResolver<HttpClientOptions> {

    @ConfigProperty(name = "quarkus.rest-client.read-timeout")
    int milliseconds;

    @Override
    public HttpClientOptions getContext(Class<?> type) {
        HttpClientOptions options = new HttpClientOptions();
        options.setIdleTimeout(milliseconds).setIdleTimeoutUnit(TimeUnit.MILLISECONDS);
        return options;
    }
}
