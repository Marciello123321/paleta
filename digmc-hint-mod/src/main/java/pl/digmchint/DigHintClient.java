package pl.digmchint;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.fabricmc.fabric.api.event.player.AttackEntityCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.item.ItemStack;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.ActionResult;
import org.lwjgl.glfw.GLFW;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;

/**
 * Mod TYLKO PODPOWIADAJACY. Nic nie uzywa za gracza, nie celuje, nie klika.
 * Wykrywa uzycie eventowki po nazwie przedmiotu w rece (slowa kluczowe w configu).
 */
public class DigHintClient implements ClientModInitializer {
	static class Cfg {
		double bellToField = 2.0;   // s od dzwonka do pola
		double fieldDuration = 8.0; // s dzialania pola
		int cdBell = 60, cdField = 90, cdCastle = 120, cdWand = 60; // cooldowny (s) - USTAW WLASNE
		String bell = "dzwon", field = "pole", castle = "zamek", wand = "różd"; // fragmenty nazw (male litery)
		// --- wykrywanie lampionu / Regeneracji 4 u innych graczy ---
		String lantern = "lampion";   // fragment nazwy lampionu (plus zwykle latarnie z MC)
		double regenThreshold = 5.0;  // HP/s leczenia uznane za lampion (Regen V ~6.7 HP/s, Regen IV ~3.3, jedzenie max ~2, zlote jablko ~0.8)
		int regenWindowTicks = 30;    // z ilu tickow liczyc (20 tickow = 1 s)
		double watchRange = 32;       // zasieg obserwowania graczy (kratki)
		double lanternCooldown = 60;  // cooldown lampionu przeciwnika (s) - USTAW Z SERWERA
		boolean showTargetItem = true; // pokaz przedmiot (nazwa + opis) gracza, w ktorego celujesz
		double lanternSeconds = 10;   // ile s trwa efekt lampionu (USTAW Z SERWERA)
		double lowHp = 8;             // ponizej tylu HP (8 = 4 serca) "MA MALO HP" / "UCIEKA"
	}

	enum State { IDLE, ARMED, WAIT_FIELD, FIELD_ACTIVE }

	static Cfg cfg = new Cfg();
	static State state = State.IDLE;
	static long t0, cdBellT, cdFieldT, cdCastleT, cdWandT, lastEvent;
	static String lastHint = "";
	static KeyBinding startKey;

	@Override
	public void onInitializeClient() {
		loadConfig();
		startKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.digmchint.start",
				InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_H, "category.digmchint"));

		ClientTickEvents.END_CLIENT_TICK.register(c -> {
			while (startKey.wasPressed()) {
				state = state == State.IDLE ? State.ARMED : State.IDLE;
				lastEvent = now();
			}
			if (state != State.IDLE && now() - lastEvent > 45000) state = State.IDLE;
			RegenWatcher.tick(c);
		});
		UseItemCallback.EVENT.register((p, w, h) -> {
			if (w.isClient()) onUse(p.getStackInHand(h));
			return ActionResult.PASS;
		});
		AttackEntityCallback.EVENT.register((p, w, h, e, hit) -> {
			if (w.isClient()) onUse(p.getStackInHand(h));
			return ActionResult.PASS;
		});
		HudRenderCallback.EVENT.register((ctx, tick) -> {
			render(ctx);
			MinecraftClient mc = MinecraftClient.getInstance();
			if (mc.player != null && !mc.options.hudHidden) RegenWatcher.render(ctx, mc);
		});
	}

	static long now() { return System.currentTimeMillis(); }

	static boolean has(String name, String key) {
		return key != null && !key.isEmpty() && name.contains(key.toLowerCase(Locale.ROOT));
	}

	static void onUse(ItemStack s) {
		if (s.isEmpty()) return;
		String n = s.getName().getString().toLowerCase(Locale.ROOT);
		long t = now();
		if (has(n, cfg.bell) && t >= cdBellT) {
			cdBellT = t + cfg.cdBell * 1000L; state = State.WAIT_FIELD; t0 = t; lastEvent = t;
		} else if (has(n, cfg.field) && t >= cdFieldT) {
			cdFieldT = t + cfg.cdField * 1000L; state = State.FIELD_ACTIVE; t0 = t; lastEvent = t;
		} else if (has(n, cfg.wand) && t >= cdWandT) {
			cdWandT = t + cfg.cdWand * 1000L; lastEvent = t;
		} else if (has(n, cfg.castle) && t >= cdCastleT) {
			cdCastleT = t + cfg.cdCastle * 1000L; state = State.IDLE; lastEvent = t;
		}
	}

	static String cd(String name, long until) {
		long r = (until - now() + 999) / 1000;
		return name + ": " + (r > 0 ? r + " s" : "GOTOWE");
	}

	static void render(DrawContext ctx) {
		MinecraftClient mc = MinecraftClient.getInstance();
		if (mc.player == null || mc.options.hudHidden) return;
		var tr = mc.textRenderer;
		// liczniki cooldownow w lewym gornym rogu
		String[] lines = { cd("Dzwonek", cdBellT), cd("Pole", cdFieldT), cd("Różdżka", cdWandT), cd("Zamek", cdCastleT) };
		for (int i = 0; i < lines.length; i++) ctx.drawTextWithShadow(tr, lines[i], 6, 6 + i * 11, lines[i].endsWith("GOTOWE") ? 0x55FF55 : 0xFF5555);

		String hint = null; int color = 0xFFFF55;
		double el = (now() - t0) / 1000.0;
		switch (state) {
			case ARMED -> { hint = "UŻYJ DZWONKA TERAZ"; color = 0xFF5555; }
			case WAIT_FIELD -> {
				double r = cfg.bellToField - el;
				if (r > 0) { hint = String.format("Pole śmierci za %.1f s", r); color = 0x55AAFF; }
				else { hint = "UŻYJ POLA ŚMIERCI TERAZ"; color = 0xFF5555; }
			}
			case FIELD_ACTIVE -> {
				double r = cfg.fieldDuration - el;
				if (r > 0) { hint = String.format("Pole działa - BIJ! %.1f s", r); color = 0x55FF55; }
				else { hint = "RÓŻDŻKA (jeśli ma lampion) / ZAMEK Z PIASKU"; color = 0xFF5555; }
			}
			default -> {}
		}
		if (hint != null) {
			if (!hint.equals(lastHint) && (hint.startsWith("UŻYJ") || hint.startsWith("RÓ"))) {
				mc.player.playSound(SoundEvents.ENTITY_EXPERIENCE_ORB_PICKUP, 1f, 1f);
			}
			lastHint = hint;
			int w = ctx.getScaledWindowWidth(), h = ctx.getScaledWindowHeight();
			var m = ctx.getMatrices();
			m.push();
			m.scale(2f, 2f, 1f);
			ctx.drawCenteredTextWithShadow(tr, hint, w / 4, h / 4 - 30, color);
			m.pop();
		} else lastHint = "";
	}

	static void loadConfig() {
		Path p = FabricLoader.getInstance().getConfigDir().resolve("digmc-hint.json");
		Gson g = new GsonBuilder().setPrettyPrinting().create();
		try {
			if (Files.exists(p)) cfg = g.fromJson(Files.readString(p), Cfg.class);
			else Files.writeString(p, g.toJson(cfg));
		} catch (Exception e) { System.err.println("[digmchint] config: " + e); }
	}
}
