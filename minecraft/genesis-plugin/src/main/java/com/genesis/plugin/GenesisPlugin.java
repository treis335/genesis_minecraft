package com.genesis.plugin;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.bukkit.ChatColor;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.HashMap;
import java.util.Map;
import java.util.logging.Level;

/**
 * PROJECT GENESIS — Minecraft Plugin entrypoint (Milestone 2).
 *
 * Responsibilities per spec §43: authentication/registration on join,
 * commands, and communication with the backend. All business logic
 * (balances, claims, rewards) lives server-side in the API.
 */
public class GenesisPlugin extends JavaPlugin implements Listener, CommandExecutor {

    private GenesisApiClient apiClient;

    // Cache of minecraftUid -> genesis playerId, resolved on join.
    private final Map<String, String> playerIdCache = new HashMap<>();

    @Override
    public void onEnable() {
        saveDefaultConfig();

        String apiUrl = getConfig().getString("api.url", "http://localhost:4000");
        String apiKey = getConfig().getString("api.key", "change-me-shared-secret");
        this.apiClient = new GenesisApiClient(apiUrl, apiKey);

        getServer().getPluginManager().registerEvents(this, this);
        getCommand("genesis").setExecutor(this);
        getCommand("balance").setExecutor(this);
        getCommand("claim").setExecutor(this);

        getLogger().info("PROJECT GENESIS plugin enabled. API: " + apiUrl);
    }

    @EventHandler
    public void onPlayerJoin(PlayerJoinEvent event) {
        Player player = event.getPlayer();
        apiClient.registerPlayer(player.getUniqueId(), player.getName())
                .thenAccept(response -> {
                    if (response.statusCode() >= 200 && response.statusCode() < 300) {
                        JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
                        playerIdCache.put(player.getUniqueId().toString(), json.get("id").getAsString());
                    } else {
                        getLogger().log(Level.WARNING,
                                "Failed to register player " + player.getName() + ": " + response.body());
                    }
                })
                .exceptionally(ex -> {
                    getLogger().log(Level.SEVERE, "Genesis API unreachable on join", ex);
                    return null;
                });
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage("Only players can use this command.");
            return true;
        }

        String genesisId = playerIdCache.get(player.getUniqueId().toString());
        if (genesisId == null) {
            player.sendMessage(ChatColor.RED + "[Genesis] Still syncing your account, try again in a moment.");
            return true;
        }

        switch (label.toLowerCase()) {
            case "genesis" -> player.sendMessage(ChatColor.GOLD + "PROJECT GENESIS — use /balance and /claim.");
            case "balance" -> handleBalance(player, genesisId);
            case "claim" -> handleClaim(player, genesisId);
            default -> {
                return false;
            }
        }
        return true;
    }

    private void handleBalance(Player player, String genesisId) {
        apiClient.getWallet(genesisId).thenAccept(response -> {
            if (response.statusCode() == 200) {
                JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
                player.sendMessage(ChatColor.GREEN + "[Genesis] Balance: " + json.get("balance").getAsString() + " $G");
            } else {
                player.sendMessage(ChatColor.RED + "[Genesis] Could not fetch balance.");
            }
        });
    }

    private void handleClaim(Player player, String genesisId) {
        apiClient.claimDaily(genesisId).thenAccept(response -> {
            if (response.statusCode() == 200) {
                JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
                player.sendMessage(ChatColor.GREEN + "[Genesis] Claimed " + json.get("amount").getAsString()
                        + " $G. New balance: " + json.get("balance").getAsString());
            } else if (response.statusCode() == 429) {
                JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
                player.sendMessage(ChatColor.YELLOW + "[Genesis] Already claimed. Next claim at: "
                        + json.get("nextClaimAt").getAsString());
            } else {
                player.sendMessage(ChatColor.RED + "[Genesis] Claim failed.");
            }
        });
    }
}
