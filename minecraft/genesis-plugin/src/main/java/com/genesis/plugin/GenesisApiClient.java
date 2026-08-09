package com.genesis.plugin;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/**
 * Thin HTTP client that talks to the PROJECT GENESIS backend API.
 *
 * IMPORTANT (spec §12): this plugin is a dumb client. It never decides
 * balances, ownership or rewards itself — it only calls the API and
 * displays whatever the server (the real source of truth) returns.
 */
public class GenesisApiClient {

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private final String baseUrl;
    private final String apiKey;

    public GenesisApiClient(String baseUrl, String apiKey) {
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + path))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .header("x-genesis-api-key", apiKey);
    }

    public CompletableFuture<HttpResponse<String>> registerPlayer(UUID minecraftUid, String username) {
        String body = String.format(
                "{\"minecraftUid\":\"%s\",\"username\":\"%s\"}", minecraftUid, username);
        HttpRequest req = request("/api/v1/player/register")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString());
    }

    public CompletableFuture<HttpResponse<String>> getWallet(String playerId) {
        HttpRequest req = request("/api/v1/player/" + playerId + "/wallet").GET().build();
        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString());
    }

    public CompletableFuture<HttpResponse<String>> claimDaily(String playerId) {
        String body = String.format("{\"playerId\":\"%s\"}", playerId);
        HttpRequest req = request("/api/v1/claim")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString());
    }
}
