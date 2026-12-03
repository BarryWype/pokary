import { Redirect, useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { HeroCard } from '@/components/HeroCard';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Text } from '@/components/Text';
import { BottomNav } from '@/components/village/BottomNav';
import { SETTINGS_READY } from '@/components/village/GlobalNav';
import { InventoryPanel } from '@/components/village/InventoryPanel';
import { SetOutPanel } from '@/components/village/SetOutPanel';
import { ShopPanel } from '@/components/village/ShopPanel';
import { SitePanel } from '@/components/village/SitePanel';
import { TavernPanel } from '@/components/village/TavernPanel';
import { VillageFrieze } from '@/components/village/VillageFrieze';
import { StoryCard } from '@/components/StoryCard';
import { dishesText } from '@/content/dishes';
import { actOneFx, guildFx } from '@/content/fx';
import { heroClasses } from '@/content/heroes';
import { squadSize } from '@/content/roster';
import { afterPickCards, dungeonsHint, introColdOpen, newGameText, storyCards, storySequences, type StoryCardDef } from '@/content/story';
import { buildings, hallNav, hallOverview, shopStageOf, villageNames, type VillageBuilding } from '@/content/village';
import { materials } from '@/content/materials';
import { dungeonsHintDue, innCellar } from '@/game/locations';
import { currentObjective, markCardSeen, markEntrySeen } from '@/game/story';
import { rosterCap } from '@/game/profile';
import { carriedHp, isKnockedOut, woundsOf } from '@/game/taverns/heal';
import { heroStats } from '@/game/team/team';
import { buildProgress, markWorkshopRevealed } from '@/game/village/build';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** A new player picks their first three heroes from the offer: who carries the wounded captain out. */
function NewGame({ onPicked }: { onPicked: (picked: string[]) => void }) {
  const insets = useSafeAreaInsets();
  const offer = useGameStore((s) => s.offer);
  const beginOffer = useGameStore((s) => s.beginOffer);
  const pendingSeen = useGameStore((s) => s.pendingSeen);
  const markPendingSeen = useGameStore((s) => s.markPendingSeen);
  const [picked, setPicked] = useState<string[]>([]);
  // The voiced narration's cold open (intro-1, intro-2) plays before the pick screen, over whatever is behind.
  // It shows only the cards not yet seen, so a restart partway through never plays a card twice (adjusted
  // during render, like the frieze's stages). It waits for the screen to be focused: "Erase and start over"
  // renders this screen under the menu first, and a cold open started there was marked seen and cut off
  // when the menu closed, so the new game opened with no captain.
  const focused = useIsFocused();
  const [coldOpen, setColdOpen] = useState<StoryCardDef[] | null>(null);
  if (offer && focused && coldOpen === null) {
    const remaining = introColdOpen.filter((card) => !pendingSeen.includes(card.id));
    if (remaining.length > 0) setColdOpen(remaining);
  }
  if (!offer) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Pocket Mercenaries</Text>
        <Text style={styles.lead}>Hire a squad of three, then take them into the dark.</Text>
        <BronzeFrame size="small" frameKey="new-game">
          <Button title="New game" onPress={beginOffer} />
        </BronzeFrame>
      </View>
    );
  }
  const roster = { gear: offer.flatMap((r) => r.gear) };
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < squadSize ? [...p, id] : p));
  return (
    <>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>{newGameText.title}</Text>
        <Text style={styles.lead}>{newGameText.line}</Text>
        <Text style={styles.muted}>{`${offer.length} mercenaries ask for work. Pick ${squadSize}: the first one picked leads in the front row.`}</Text>
        {offer.map(({ hero }) => (
          <BronzeFrame key={hero.id} size="small" frameKey={`pick|${hero.id}`} style={styles.pickFrame}>
            <HeroCard hero={hero} roster={roster} selected={picked.includes(hero.id)} onPress={() => toggle(hero.id)} />
          </BronzeFrame>
        ))}
        <BronzeFrame size="small" frameKey="hire" style={styles.pickFrame}>
          <Button title={newGameText.button} disabled={picked.length !== squadSize} onPress={() => onPicked(picked)} />
        </BronzeFrame>
      </ScrollView>
      {coldOpen && coldOpen.length > 0 ? <StoryCard cards={coldOpen} onShow={markPendingSeen} onDone={() => setColdOpen([])} /> : null}
    </>
  );
}

type HallPanel = 'overview' | 'roster' | 'tavern' | 'shop' | 'site' | 'inventory' | 'setOut';

/** The panel a frieze building opens. */
const panelOfBuilding = (building: VillageBuilding): HallPanel => (building === 'inn' ? 'tavern' : building === 'shop' ? 'shop' : 'site');

/** The nav entries that open a hall panel (the global nav lands here with ?panel=). */
const navPanels = ['roster', 'inventory', 'setOut'] as const;
type NavPanel = (typeof navPanels)[number];

/**
 * Between runs: the village frieze up top (tap the inn, the shop or a rubble
 * site to open its panel), and below it the guild overview or one panel —
 * a building's, the roster's, the inventory's or where to set out — swapped
 * in place, with the bottom nav bar always there.
 */
function Hall() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  // No nav header on this route: keep the top bar clear of the status bar.
  const insets = useSafeAreaInsets();
  const profile = useGameStore((s) => s.profile);
  // Spending gold (hiring, buying, renovating) flashes brass on the gold counter.
  const fx = useFxQueue();
  const playFx = fx.play;
  const spentFrom = useRef(profile?.gold ?? 0);
  useEffect(() => {
    if (profile && profile.gold < spentFrom.current) playFx('gold', guildFx.spend);
    spentFrom.current = profile?.gold ?? 0;
  }, [profile, playFx]);
  const params = useLocalSearchParams<{ panel?: string }>();
  const [open, setOpen] = useState<VillageBuilding | null>(null);
  const [nav, setNav] = useState<NavPanel | null>(null);
  // Tamsin's hall cards after his rescue (they replace the old build tutorial), then a glint on the build button.
  const [tamsinHall, setTamsinHall] = useState(false);
  const [glintBuild, setGlintBuild] = useState(false);
  // The frieze's one-off glide / lit tag.
  const [glide, setGlide] = useState<VillageBuilding | null>(null);
  const [tag, setTag] = useState<VillageBuilding | null>(null);
  // A hall story beat, shown once when the hall regains focus: the cellar-cleared cards, then Odda's terms after the rescue, then Tamsin's stone card once the workshop stands.
  const [beatCard, setBeatCard] = useState<StoryCardDef[] | null>(null);
  // Odda's lockpick card, shown once the first time the hall shows after the cries are heard (act-one-part-3 §3).
  // The lockpick lands with the card appearing (once, by flag), so an app kill mid-card can't lose it or double it.
  const [lockpickCard, setLockpickCard] = useState<StoryCardDef[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      const p = useGameStore.getState().profile;
      if (p && p.story.flags.cellarCleared && !p.story.seenCards.includes('cellar-1')) setBeatCard(storySequences.cellar.map((id) => storyCards[id]));
      else if (p && p.story.flags.oddaRescued && !p.story.seenCards.includes('odda-2')) setBeatCard(storySequences.oddaHall.map((id) => storyCards[id]));
      else if (p && p.buildings.workshop.state === 'built' && !p.story.seenCards.includes('tamsin-stone-1')) setBeatCard([storyCards['tamsin-stone-1']]);
      else if (p && p.story.flags.ravineHeard && !p.story.flags.ravineLockpick) {
        setLockpickCard([storyCards['ravine-lockpick-1']]);
        useGameStore.getState().updateProfile((pf) => ({
          ...pf,
          lockpicks: pf.lockpicks + 1,
          story: markCardSeen({ ...pf.story, flags: { ...pf.story.flags, ravineLockpick: true } }, storyCards['ravine-lockpick-1']),
        }));
      }
    }, []),
  );
  // The lockpick's pickup, over the nav bar's inventory button, as the card closes.
  const lockpickDone = useCallback(() => {
    setLockpickCard(null);
    playFx('lockpick', actOneFx.lockpick);
  }, [playFx]);
  // The kitchen opens: the renovation burst over the inn, once.
  const wasKitchen = useRef(false);
  const kitchenOpen = profile?.story.flags.kitchenOpen ?? false;
  useEffect(() => {
    if (kitchenOpen && !wasKitchen.current) playFx('kitchen', actOneFx.larderDone);
    wasKitchen.current = kitchenOpen;
  }, [kitchenOpen, playFx]);
  // The global nav lands here with ?panel=roster|inventory|setOut.
  const paramPanel = (navPanels as readonly string[]).includes(params.panel ?? '') ? (params.panel as NavPanel) : null;
  const shown: HallPanel = paramPanel ?? (open ? panelOfBuilding(open) : nav ?? 'overview');
  const hero = (id: string) => router.push({ pathname: '/hero', params: { id } });
  /** Back to the guild overview, the default panel. */
  const home = useCallback(() => {
    setOpen(null);
    setNav(null);
    setTag(null);
    setGlintBuild(false);
    if (params.panel) router.setParams({ panel: undefined });
  }, [params.panel, router]);

  // Re-entering the hall from another route lands on the overview; Android back closes a panel first.
  useFocusEffect(home);
  // Tamsin's hall cards play when the hall gains focus after his rescue, while the workshop isn't started.
  useFocusEffect(
    useCallback(() => {
      const p = useGameStore.getState().profile;
      if (p && p.buildings.workshop.state === 'none' && p.story.flags.tamsinRescued && !p.seenBuildTutorial) setTamsinHall(true);
    }, []),
  );
  // The workshop's reveal: the first time the hall is shown after it became built, glide to it once.
  useFocusEffect(
    useCallback(() => {
      const p = useGameStore.getState().profile;
      if (p && p.buildings.workshop.state === 'built' && !p.buildings.workshop.revealed) {
        setGlide('west');
        useGameStore.getState().updateProfile(markWorkshopRevealed);
      }
    }, []),
  );
  // Building before ever hearing Tamsin's hall cards marks them seen, so they don't play after the fact.
  const workshopState = profile?.buildings.workshop.state ?? ('none' as const);
  const seenBuildTutorial = profile?.seenBuildTutorial ?? false;
  useEffect(() => {
    if (workshopState !== 'none' && !seenBuildTutorial) useGameStore.getState().updateProfile((p) => ({ ...p, seenBuildTutorial: true }));
  }, [workshopState, seenBuildTutorial]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (shown !== 'overview') {
          home();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [shown, home]),
  );

  /** Tamsin's hall cards end: mark them seen, glide to the west site and open its panel, the build button glinting. */
  const tamsinHallDone = useCallback(() => {
    setTamsinHall(false);
    useGameStore.getState().updateProfile((p) => ({ ...p, seenBuildTutorial: true }));
    if (useGameStore.getState().profile?.buildings.workshop.state !== 'none') return;
    setTag('west');
    setGlide('west');
    setOpen('west');
    setGlintBuild(true);
  }, []);

  // The store nulls the profile on "Erase and start over" while this screen is still mounted under the menu: render nothing then.
  if (!profile) return null;

  // The first run starts at the inn: while its cellar waits, a glint loops over the inn until its panel is opened.
  const cellarWaits = !!innCellar(profile);
  // After the cellar's cards, a one-off pointer at Dungeons (the trail starts there), until it or Dungeons is tapped.
  const showDungeonsHint = !beatCard && dungeonsHintDue(profile);
  const dismissDungeonsHint = () => useGameStore.getState().updateProfile((p) => ({ ...p, story: markEntrySeen(p.story, dungeonsHint.id) }));

  const wsProgress = buildProgress(profile, 'workshop');
  const workshopView = { state: workshopState, done: wsProgress?.done ?? 0, needed: wsProgress?.needed ?? buildings.workshop.buildRooms };

  /** A nav entry toggles its panel: a second tap goes back to the overview. */
  const toggleNav = (entry: NavPanel) => {
    setOpen(null);
    setNav(shown === entry ? null : entry);
    if (paramPanel) router.setParams({ panel: undefined });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <View style={styles.titleBlock}>
          <Text style={styles.villageName}>{villageNames.village}</Text>
          <Text style={styles.guildLine}>{`${villageNames.guild} · ${profile.runsPlayed} runs`}</Text>
        </View>
        <View style={styles.counters}>
          {/* Banked meat, provisions and timber sit next to the gold, but only once some have ever been banked (none before the woods). */}
          {profile.materials.meat > 0 || profile.materials.provisions > 0 || profile.materials.timber > 0 || profile.story.quests.larder.delivered > 0 ? (
            <>
              <IconLabel emoji={materials.meat.emoji} icon={materials.meat.icon} label={String(profile.materials.meat)} size={20} />
              {profile.materials.provisions > 0 ? <IconLabel emoji={materials.provisions.emoji} icon={materials.provisions.icon} label={String(profile.materials.provisions)} size={20} /> : null}
              <IconLabel emoji={materials.timber.emoji} icon={materials.timber.icon} label={String(profile.materials.timber)} size={20} />
            </>
          ) : null}
          {profile.materials.stone > 0 ? <IconLabel emoji={materials.stone.emoji} icon={materials.stone.icon} label={String(profile.materials.stone)} size={20} /> : null}
          <View>
            <IconLabel emoji="🪙" label={`${profile.gold} gold`} size={20} />
            <View pointerEvents="none" style={styles.goldFx}>
              {fx.fxAt('gold', { style: styles.fxFoot })}
            </View>
          </View>
        </View>
      </View>
      <VillageFrieze
        tier={profile.innTier}
        open={open}
        onSelect={(b) => {
          // The shop's panel waits for Marrow's rescue (act-one-part-3 §5): the bridge no longer gates it.
          if (b === 'shop' && !profile.story.flags.marrowRescued) return;
          setNav(null);
          setOpen(open === b ? null : b);
        }}
        workshop={workshopView}
        glideTo={glide}
        highlight={tag}
        shopTier={profile.shop.tier}
        lit={profile.story.flags.oddaRescued}
        shopStage={shopStageOf(profile.story.flags.marrowRescued, profile.shop.tier)}
        kitchen={profile.story.flags.kitchenOpen}
      />
      <View pointerEvents="none" style={styles.wandererFx}>
        {cellarWaits && open !== 'inn' && !reduceMotion ? <PixelFx name={actOneFx.wanderer} mode="loop" style={styles.fxFoot} /> : null}
        {fx.fxAt('kitchen', { style: styles.fxFoot })}
      </View>
      {/* The lockpick's pickup, over the nav bar's inventory button. */}
      <View pointerEvents="none" style={styles.lockpickFx}>
        {fx.fxAt('lockpick', { style: styles.fxFoot })}
      </View>
      <BronzeFrame size="large" frameKey="hall-panel" style={styles.lower}>
        <ScrollView style={styles.lowerScroll} contentContainerStyle={styles.lowerContent}>
          <Animated.View key={shown} entering={reduceMotion ? undefined : FadeIn.duration(150)}>
            {shown === 'overview' ? <GuildOverview profile={profile} onHero={hero} cellarWaits={cellarWaits} /> : null}
            {shown === 'roster' ? <RosterPanel profile={profile} onHero={hero} /> : null}
            {shown === 'tavern' ? <TavernPanel onClose={home} /> : null}
            {shown === 'shop' ? <ShopPanel onClose={home} /> : null}
            {shown === 'site' ? <SitePanel site={open === 'east' ? 'east' : 'west'} onClose={home} glintBuild={glintBuild} /> : null}
            {shown === 'inventory' ? <InventoryPanel /> : null}
            {shown === 'setOut' ? <SetOutPanel /> : null}
          </Animated.View>
        </ScrollView>
      </BronzeFrame>
      <BottomNav
        active={shown === 'roster' ? 'roster' : shown === 'inventory' ? 'inventory' : shown === 'setOut' ? 'setOut' : null}
        canSetOut={profile.squad.length > 0}
        settingsReady={SETTINGS_READY}
        pointAt={showDungeonsHint ? 'setOut' : null}
        onPress={(entry) => {
          if (entry === 'inventory') toggleNav('inventory');
          else if (entry === 'setOut') {
            if (showDungeonsHint) dismissDungeonsHint();
            toggleNav('setOut');
          }
          else if (entry === 'roster') toggleNav('roster');
          else if (entry === 'settings') router.push({ pathname: '/menu', params: { from: 'game' } });
        }}
      />
      {showDungeonsHint ? (
        <View pointerEvents="box-none" style={[styles.hintWrap, { bottom: hallNav.heightPt + insets.bottom + 4 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={dungeonsHint.line} onPress={dismissDungeonsHint} style={styles.hintBubble} testID="dungeons-hint">
            <Text style={styles.hintText}>{dungeonsHint.line}</Text>
          </Pressable>
          {/* Points down at the Dungeons slot, the third of four. */}
          <View style={styles.hintArrow} />
        </View>
      ) : null}
      {beatCard ? (
        <StoryCard
          cards={beatCard}
          onShow={(card) => useGameStore.getState().updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => setBeatCard(null)}
        />
      ) : null}
      {tamsinHall ? (
        <StoryCard
          cards={storySequences.tamsinHall.map((id) => storyCards[id])}
          onShow={(card) => useGameStore.getState().updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={tamsinHallDone}
        />
      ) : null}
      {lockpickCard ? (
        <StoryCard
          cards={lockpickCard}
          onShow={() => {}}
          onDone={lockpickDone}
        />
      ) : null}
    </View>
  );
}

type Guild = NonNullable<ReturnType<typeof useGameStore.getState>['profile']>;

/** The default panel: the guild at a glance (gold, heroes, runs), the squad, and where to tap next. */
function GuildOverview({ profile, onHero, cellarWaits }: { profile: Guild; onHero: (id: string) => void; cellarWaits: boolean }) {
  const squad = profile.squad.flatMap((s) => profile.roster.heroes.filter((h) => h.id === s.heroId));
  const stat = (value: string, label: string) => (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
  return (
    <>
      <Text style={styles.heading}>{hallOverview.title}</Text>
      <View style={styles.stats}>
        {stat(String(profile.gold), 'gold banked')}
        {stat(`${profile.roster.heroes.length} / ${rosterCap(profile)}`, 'heroes')}
        {stat(String(profile.runsPlayed), profile.runsPlayed === 1 ? 'run' : 'runs')}
      </View>
      <Text style={styles.subHeading}>The squad</Text>
      {squad.length === 0 ? <Text style={styles.muted}>No one in the squad: pick it when you set out.</Text> : null}
      {squad.map((h) => {
        const heroClass = heroClasses[h.classId];
        const maxHp = heroStats(profile.roster, h).hp;
        const carried = carriedHp(profile, h.id);
        return (
          <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`Sheet: ${h.name}`} onPress={() => onHero(h.id)} style={styles.member}>
            <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={32} />
            <View style={styles.memberLines}>
              <Text style={styles.memberName}>{`${h.name} · ${heroClass.name}, level ${h.level}`}</Text>
              <HpBar hp={carried} maxHp={maxHp} />
            </View>
            {isKnockedOut(profile, h.id) ? <Text style={styles.bad}>Knocked out</Text> : null}
          </Pressable>
        );
      })}
      {/* The objective line, in the overview hint's place and style (flow fixes §10); the cellar's own hint and the all-wounded sink hint stay. */}
      <Text style={styles.hint}>
        {cellarWaits ? hallOverview.cellarHint : profile.roster.heroes.length > 0 && profile.roster.heroes.every((h) => woundsOf(profile, h.id) > 0) ? dishesText.overviewHint : currentObjective(profile)}
      </Text>
    </>
  );
}

/** The roster panel: the guild's heroes, with their squad mark and wounds. */
function RosterPanel({ profile, onHero }: { profile: Guild; onHero: (id: string) => void }) {
  return (
    <>
      <View style={styles.header}>
        <Text style={styles.heading}>Roster</Text>
        <Text style={styles.muted}>{`${profile.roster.heroes.length} / ${rosterCap(profile)}`}</Text>
      </View>
      {profile.roster.heroes.map((hero) => (
        <HeroCard key={hero.id} hero={hero} roster={profile.roster} onPress={() => onHero(hero.id)}>
          {profile.squad.some((s) => s.heroId === hero.id) ? <Text style={styles.squadMark}>In the squad</Text> : null}
          {woundsOf(profile, hero.id) > 0 ? (
            <>
              <HpBar hp={carriedHp(profile, hero.id)} maxHp={heroStats(profile.roster, hero).hp} height={8} />
              {isKnockedOut(profile, hero.id) ? <IconLabel emoji="🩹" label="Knocked out · heal at the inn" labelStyle={styles.bad} /> : null}
            </>
          ) : null}
        </HeroCard>
      ))}
    </>
  );
}

export default function Home() {
  const profile = useGameStore((s) => s.profile);
  const running = useGameStore((s) => !!s.run);
  const entered = useGameStore((s) => s.entered);
  const startGame = useGameStore((s) => s.startGame);
  const updateProfile = useGameStore((s) => s.updateProfile);
  // After the pick, before the hall: the escape cards, then the rest of the voiced narration (intro-3 to intro-6),
  // over the hall that opens on the dark inn.
  const [escape, setEscape] = useState<StoryCardDef[] | null>(null);
  const onPicked = (picked: string[]) => {
    const offer = useGameStore.getState().offer;
    startGame(picked);
    if (offer) {
      setEscape(afterPickCards(offer, picked));
      // The escape beat is reached as the cards play.
      updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true } } }));
    }
  };
  // Every launch opens on the main menu; Continue comes back here.
  if (!entered) return <Redirect href="/menu" />;
  // A run in progress (the app was closed mid-run) picks up on the map; the map sends a fight on to its screen.
  if (profile && running) return <Redirect href="/run/map" />;
  return profile ? (
    <View style={styles.screen}>
      <Hall />
      {escape ? (
        <StoryCard
          cards={escape}
          onShow={(card) => updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => setEscape(null)}
        />
      ) : null}
    </View>
  ) : (
    <NewGame onPicked={onPicked} />
  );
}

const styles = StyleSheet.create({
  fxFoot: { left: 0, top: 0 },
  goldFx: { position: 'absolute', left: '50%', top: '100%' },
  /** Over the inn on the frieze, where a wanderer's glint plays. */
  wandererFx: { position: 'absolute', left: '18%', top: '16%' },
  /** Over the nav bar's inventory button, where the lockpick's pickup plays. */
  lockpickFx: { position: 'absolute', left: '31%', bottom: 44 },
  /** The Zs' top-left, by the card's top-right corner. */
  sleep: { position: 'absolute', right: 96, top: 4 },
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 10 },
  pickFrame: { marginBottom: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 36 },
  lead: { fontSize: 18, textAlign: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8 },
  counters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleBlock: { flex: 1 },
  villageName: { fontSize: 22 },
  guildLine: { fontSize: 12, color: ui.textMuted },
  lower: { flex: 1, marginHorizontal: 12, marginTop: 10, marginBottom: 10 },
  lowerScroll: { flex: 1 },
  lowerContent: { padding: 10, gap: 8, flexGrow: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heading: { fontSize: 22, flex: 1 },
  muted: { color: ui.textMuted, fontSize: 14 },
  squadMark: { fontSize: 13, color: ui.gild },
  subHeading: { fontSize: 16, color: ui.textMuted },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 6, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.rim },
  statValue: { fontSize: 20 },
  statLabel: { fontSize: 12, color: ui.textMuted },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.rim },
  memberLines: { flex: 1, gap: 4 },
  memberName: { fontSize: 14 },
  hint: { fontSize: 13, color: ui.textMuted, marginTop: 4 },
  bad: { color: ui.danger },
  /** The Dungeons pointer: a bronze-rimmed bubble over the nav bar, its arrow over the third slot. */
  hintWrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  hintBubble: { maxWidth: 300, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: bronze.highlight },
  hintText: { fontSize: 15, textAlign: 'center' },
  hintArrow: {
    position: 'absolute',
    bottom: -10,
    left: '62.5%',
    marginLeft: -10,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: bronze.highlight,
  },
  /** Step 2 doesn't dim or block: the site panel below stays open and its build button tappable. */
});
