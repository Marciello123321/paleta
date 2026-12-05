package pl.digmchint;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.entity.Entity;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.component.DataComponentTypes;
import net.minecraft.component.type.LoreComponent;
import net.minecraft.text.Text;
import net.minecraft.entity.data.DataTracker;
import net.minecraft.entity.effect.StatusEffects;
import net.minecraft.particle.EntityEffectParticleEffect;
import net.minecraft.sound.SoundEvents;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Czyta HP innych graczy (to samo, co pokazuja mody typu Player Health Indicators)
 * i wykrywa szybkie leczenie = Regeneracja 5 z lampionu (lampion jest nieskonczony).
 * Regen V leczy ok. 6.7 HP/s, Regen IV ok. 3.3 HP/s, zwykle leczenie z jedzenia max ok. 2 HP/s, zloty ogryzek (Regen II) ok. 0.8 HP/s.
 */
public class RegenWatcher {
	static class Track {
		final ArrayDeque<float[]> samples = new ArrayDeque<>(); // {tick, hp}
		long regenUntil, lastSound, lanternUsedUntil;
		boolean lantern, gliding, low, regenFx;
		int lanternCount;
		long lanternHeldAt, lanternReadyAt;
		String name = "";
		float hp, max;
	}

	static final Map<UUID, Track> tracks = new HashMap<>();
	static long tick;

	static boolean isLantern(ItemStack s, String key) {
		if (s.isEmpty()) return false;
		if (s.isOf(Items.LANTERN) || s.isOf(Items.SOUL_LANTERN)) return true;
		return key != null && !key.isEmpty() && s.getName().getString().toLowerCase(Locale.ROOT).contains(key);
	}

	static void tick(MinecraftClient mc) {
		if (mc.world == null || mc.player == null) { tracks.clear(); return; }
		tick++;
		DigHintClient.Cfg c = DigHintClient.cfg;
		double range2 = c.watchRange * c.watchRange;
		long now = System.currentTimeMillis();
		Map<UUID, Boolean> seen = new HashMap<>();
		for (AbstractClientPlayerEntity p : mc.world.getPlayers()) {
			if (p == mc.player || p.isSpectator() || mc.player.squaredDistanceTo(p) > range2) continue;
			Track t = tracks.computeIfAbsent(p.getUuid(), u -> new Track());
			seen.put(p.getUuid(), true);
			t.name = p.getName().getString();
			t.hp = p.getHealth() + p.getAbsorptionAmount();
			t.max = p.getMaxHealth();
			// --- 1) lampion w rece: samo trzymanie NIE alarmuje, ale spadek ilosci = uzyl ---
			int cnt = lanternCount(p.getMainHandStack(), c.lantern) + lanternCount(p.getOffHandStack(), c.lantern);
			if (t.lantern && cnt > 0 && cnt < t.lanternCount) markLanternUsed(mc, t, now, c);
			t.lantern = cnt > 0;
			if (t.lantern) t.lanternHeldAt = now;
			t.lanternCount = cnt;
			// --- 2) efekty widoczne po czasteczkach (kolor Regeneracji) ---
			boolean fx = hasRegenParticles(p);
			// pojawily sie czasteczki regeneracji, a przed chwila trzymal lampion = uzyl lampionu
			if (fx && !t.regenFx && now - t.lanternHeldAt < 2000) markLanternUsed(mc, t, now, c);
			t.regenFx = fx;
			boolean glideNow = p.isGliding();
			boolean lowNow = t.hp <= c.lowHp;
			if (glideNow && !t.gliding && lowNow) alert(mc, t, now); // ucieka z malym HP
			t.gliding = glideNow;
			t.low = lowNow;

			t.samples.addLast(new float[]{tick, p.getHealth()});
			while (!t.samples.isEmpty() && tick - t.samples.peekFirst()[0] > c.regenWindowTicks) t.samples.removeFirst();
			// suma samego leczenia (spadki HP od twoich uderzen nie psuja wyniku)
			float healed = 0, prev = -1;
			for (float[] s : t.samples) { if (prev >= 0 && s[1] > prev) healed += s[1] - prev; prev = s[1]; }
			double perSec = healed / (c.regenWindowTicks / 20.0);
			// --- 3) tempo leczenia jak Regeneracja 4 ---
			if (t.samples.size() >= c.regenWindowTicks / 2 && perSec >= c.regenThreshold) {
				if (now > t.regenUntil) alert(mc, t, now);
				t.regenUntil = now + 1500;
				if (t.regenFx) markLanternUsed(mc, t, now, c); // czasteczki regeneracji + szybkie leczenie = lampion
			}
			// efekt z lampionu trwa dopoki widac czasteczki regeneracji
			if (t.regenFx && now < t.lanternUsedUntil) t.lanternUsedUntil = Math.max(t.lanternUsedUntil, now + 1000);
		}
		tracks.keySet().removeIf(u -> !seen.containsKey(u));
	}

	static int lanternCount(ItemStack s, String key) { return isLantern(s, key) ? s.getCount() : 0; }

	static void markLanternUsed(MinecraftClient mc, Track t, long now, DigHintClient.Cfg c) {
		if (now > t.lanternUsedUntil) {
			alert(mc, t, now);
			t.lanternReadyAt = now + (long) (c.lanternCooldown * 1000); // nowe uzycie -> start licznika cooldownu
		}
		t.lanternUsedUntil = Math.max(t.lanternUsedUntil, now + (long) (c.lanternSeconds * 1000));
	}

	/** Czy gracz ma czasteczki efektu w kolorze Regeneracji (serwer wysyla kolory efektow, nie ich liste). */
	static boolean hasRegenParticles(AbstractClientPlayerEntity p) {
		try {
			int rc = StatusEffects.REGENERATION.value().getColor();
			List<DataTracker.SerializedEntry<?>> entries = p.getDataTracker().getChangedEntries();
			if (entries == null) return false;
			for (DataTracker.SerializedEntry<?> e : entries) {
				if (!(e.value() instanceof List<?> list)) continue;
				for (Object o : list) {
					if (o instanceof EntityEffectParticleEffect pe) {
						int r = Math.round(pe.getRed() * 255), g = Math.round(pe.getGreen() * 255), b = Math.round(pe.getBlue() * 255);
						if (Math.abs(r - ((rc >> 16) & 255)) < 8 && Math.abs(g - ((rc >> 8) & 255)) < 8 && Math.abs(b - (rc & 255)) < 8) return true;
					}
				}
			}
		} catch (Throwable ignored) { }
		return false;
	}

	static void alert(MinecraftClient mc, Track t, long now) {
		if (now - t.lastSound < 2000) return;
		t.lastSound = now;
		mc.player.playSound(SoundEvents.BLOCK_ANVIL_LAND, 0.6f, 1.6f);
	}

	static void render(DrawContext ctx, MinecraftClient mc) {
		if (tracks.isEmpty()) return;
		var tr = mc.textRenderer;
		long now = System.currentTimeMillis();
		int w = ctx.getScaledWindowWidth(), h = ctx.getScaledWindowHeight();
		Entity target = mc.targetedEntity;

		// lista graczy z HP po prawej stronie (jak Player Health Indicators, tylko w rogu)
		List<Map.Entry<UUID, Track>> list = new ArrayList<>(tracks.entrySet());
		int y = 6;
		String alertName = null, alertText = null; int alertPrio = 0;
		for (var e : list) {
			Track t = e.getValue();
			boolean regen = now < t.regenUntil;
			boolean isTarget = target != null && target.getUuid().equals(e.getKey());
			String line = (isTarget ? "> " : "") + t.name + "  " + String.format("%.1f", t.hp / 2f) + "❤"
					+ (now < t.lanternUsedUntil ? "  U\u017bY\u0141 LAMPIONU!" : regen ? "  REGEN!" : t.regenFx ? "  [regen]" : "")
					+ (t.lantern ? "  [ma lampion]" : "") + (t.gliding ? "  [LECI]" : "")
					+ (t.lanternReadyAt > 0 ? (now < t.lanternReadyAt ? "  lampion: " + ((t.lanternReadyAt - now + 999) / 1000) + "s" : "  lampion: GOTOWY") : "");
			int color = regen || now < t.lanternUsedUntil ? 0xFF5555 : t.low ? 0xFFAA00 : (isTarget ? 0xFFFF55 : 0xFFFFFF);
			ctx.drawTextWithShadow(tr, line, w - tr.getWidth(line) - 6, y, color);
			y += 11;
			// priorytet: ucieka > regeneracja > lampion > malo HP; gracz w celowniku wygrywa remis
			int prio = 0; String txt = null;
			if (t.gliding && t.low) { prio = 4; txt = "UCIEKA \u2013 DZWONEK!"; }
			else if (now < t.lanternUsedUntil) { prio = 3; txt = "U\u017bY\u0141 LAMPIONU \u2013 R\u00d3\u017bD\u017bKA!"; }
			else if (regen) { prio = 2; txt = "REGENERACJA \u2013 R\u00d3\u017bD\u017bKA!"; }
			else if (t.low && (isTarget || target == null)) { prio = 1; txt = "MA MA\u0141O HP \u2013 ATAKUJ!"; }
			if (txt != null && (prio > alertPrio || (prio == alertPrio && isTarget))) { alertPrio = prio; alertText = txt; alertName = t.name; }
		}

		// podglad przedmiotu w rece gracza, w ktorego celujesz (nazwa + opis/lore, jesli serwer go wysyla)
		if (DigHintClient.cfg.showTargetItem && target instanceof AbstractClientPlayerEntity tp) {
			int iy = h / 2 + 64;
			for (ItemStack st : new ItemStack[]{tp.getMainHandStack(), tp.getOffHandStack()}) {
				if (st.isEmpty()) continue;
				ctx.drawItem(st, w / 2 - 8, iy);
				iy += 18;
				ctx.drawCenteredTextWithShadow(tr, st.getName(), w / 2, iy, 0xFFFFFF);
				iy += 10;
				LoreComponent lore = st.get(DataComponentTypes.LORE);
				if (lore != null) {
					int n = 0;
					for (Text line : lore.lines()) {
						if (n++ >= 6) break;
						ctx.drawCenteredTextWithShadow(tr, line, w / 2, iy, 0xAAAAAA);
						iy += 10;
					}
				}
				iy += 4;
			}
		}

		if (alertName != null) {
			String big = alertText;
			var m = ctx.getMatrices();
			m.push();
			m.scale(2f, 2f, 1f);
			ctx.drawCenteredTextWithShadow(tr, big, w / 4, h / 4 + 14, alertPrio == 1 ? 0xFFAA00 : 0xFF3333);
			m.pop();
			ctx.drawCenteredTextWithShadow(tr, alertName, w / 2, h / 2 + 50, 0xFFFFFF);
		}
	}
}
