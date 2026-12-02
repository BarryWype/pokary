import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { HeroCard } from '@/components/HeroCard';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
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
import { afterPickCards, bridgeOpen, introColdOpen, newGameText, portraits, storyCards, storySequences, type StoryCardDef } from '@/content/story';
import { buildings, buildTutorial, hallOverview, shopStageOf, villageNames, type VillageBuilding } from '@/content/village';
import { materials } from '@/content/materials';
import { markCardSeen } from '@/game/story';
import { rosterCap } from '@/game/profile';
import { carriedHp, isKnockedOut, woundsOf } from '@/game/taverns/heal';
import { heroStats } from '@/game/team/team';
import { buildProgress, markWorkshopRevealed } from '@/game/village/build';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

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
  // during render, like the frieze's stages).
  const [coldOpen, setColdOpen] = useState<StoryCardDef[] | null>(null);
  if (offer && coldOpen === null) {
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
  // The build tutorial's step, and the frieze's one-off glide / lit tag.
  const [tut, setTut] = useState<0 | 1 | 2 | null>(null);
  const [glide, setGlide] = useState<VillageBuilding | null>(null);
  const [tag, setTag] = useState<VillageBuilding | null>(null);
  // A hall story beat, shown once when the hall regains focus: the cellar-cleared cards, then Odda's terms after the rescue.
  const [beatCard, setBeatCard] = useState<StoryCardDef[] | null>(null);
  // Odda's lockpick card, shown once the first time the hall shows after the cries are heard (act-one-part-3 §3).
  // The lockpick lands with the card appearing (once, by flag), so an app kill mid-card can't lose it or double it.
  const [lockpickCard, setLockpickCard] = useState<StoryCardDef[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      const p = useGameStore.getState().profile;
      if (p && p.story.flags.cellarCleared && !p.story.seenCards.includes('cellar-1')) setBeatCard(storySequences.cellar.map((id) => storyCards[id]));
      else if (p && p.story.flags.oddaRescued && !p.story.seenCards.includes('odda-2')) setBeatCard(storySequences.oddaHall.map((id) => storyCards[id]));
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
  // A one-off glint on the inn the first time each wanderer appears at the door.
  const wandererSeen = useRef<string | null>(null);
  const wanderer = profile?.story.recruits.wanderer ?? null;
  useEffect(() => {
    if (wanderer && wandererSeen.current !== wanderer.hero.id) {
      wandererSeen.current = wanderer.hero.id;
      playFx('wanderer', actOneFx.wanderer);
    }
  }, [wanderer, playFx]);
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
    if (params.panel) router.setParams({ panel: undefined });
  }, [params.panel, router]);

  // Re-entering the hall from another route lands on the overview; Android back closes a panel first.
  useFocusEffect(home);
  // The build tutorial starts when the hall gains focus after Tamsin is rescued (his trigger, not gold).
  useFocusEffect(
    useCallback(() => {
      const p = useGameStore.getState().profile;
      if (p && p.buildings.workshop.state === 'none' && p.story.flags.tamsinRescued && !p.seenBuildTutorial) setTut(0);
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
  // Building before ever seeing the tutorial marks it seen (in the store); while it's
  // showing, the build moves it to its last step (adjusted during render, like the frieze's stages).
  const workshopState = profile?.buildings.workshop.state ?? ('none' as const);
  const seenBuildTutorial = profile?.seenBuildTutorial ?? false;
  if (workshopState !== 'none' && tut !== null && tut !== 2) setTut(2);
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

  /** The tutorial's dismiss: mark it seen and drop the overlay. */
  const dismissTut = useCallback(() => {
    setTut(null);
    setTag(null);
    useGameStore.getState().updateProfile((p) => ({ ...p, seenBuildTutorial: true }));
  }, []);

  // The store nulls the profile on "Erase and start over" while this screen is still mounted under the menu: render nothing then.
  if (!profile) return null;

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
          {/* Banked provisions, timber and stone sit next to the gold, but only once some have ever been banked (none before the woods). */}
          {profile.materials.provisions > 0 || profile.materials.timber > 0 || profile.story.quests.larder.delivered > 0 ? (
            <>
              <IconLabel emoji={materials.provisions.emoji} icon={materials.provisions.icon} label={String(profile.materials.provisions)} size={20} />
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
        lit={bridgeOpen(profile)}
        shopStage={shopStageOf(profile.story.flags.marrowRescued, profile.shop.tier)}
        kitchen={profile.story.flags.kitchenOpen}
      />
      <View pointerEvents="none" style={styles.wandererFx}>
        {fx.fxAt('wanderer', { style: styles.fxFoot })}
        {fx.fxAt('kitchen', { style: styles.fxFoot })}
      </View>
      {/* The lockpick's pickup, over the nav bar's inventory button. */}
      <View pointerEvents="none" style={styles.lockpickFx}>
        {fx.fxAt('lockpick', { style: styles.fxFoot })}
      </View>
      <BronzeFrame size="large" frameKey="hall-panel" style={styles.lower}>
        <ScrollView style={styles.lowerScroll} contentContainerStyle={styles.lowerContent}>
          <Animated.View key={shown} entering={reduceMotion ? undefined : FadeIn.duration(150)}>
            {shown === 'overview' ? <GuildOverview profile={profile} onHero={hero} /> : null}
            {shown === 'roster' ? <RosterPanel profile={profile} onHero={hero} /> : null}
            {shown === 'tavern' ? <TavernPanel onClose={home} /> : null}
            {shown === 'shop' ? <ShopPanel onClose={home} /> : null}
            {shown === 'site' ? <SitePanel site={open === 'east' ? 'east' : 'west'} onClose={home} glintBuild={tut === 1} /> : null}
            {shown === 'inventory' ? <InventoryPanel /> : null}
            {shown === 'setOut' ? <SetOutPanel /> : null}
          </Animated.View>
        </ScrollView>
      </BronzeFrame>
      {tut !== null ? (
        <View style={[styles.tutorial, tut === 1 && styles.tutorialStep2]} pointerEvents={tut === 1 ? 'box-none' : 'auto'}>
          <View style={styles.tutorialCard}>
            <Panel>
              <View style={styles.tutorialHead}>
                <Image source={portraits.tamsin} style={styles.tutorialPortrait} resizeMode="contain" fadeDuration={0} />
                <Text style={styles.tutorialTitle}>{buildTutorial.title[tut]}</Text>
              </View>
              <Text style={styles.tutorialText}>{buildTutorial.text[tut]}</Text>
              {tut === 0 ? (
                <Button
                  title={buildTutorial.next}
                  onPress={() => {
                    setTut(1);
                    setTag('west');
                    setGlide('west');
                    setOpen('west');
                  }}
                />
              ) : null}
              {tut === 1 ? <Button small title={buildTutorial.skip} onPress={dismissTut} /> : null}
              {tut === 2 ? <Button title={buildTutorial.done} onPress={dismissTut} /> : null}
            </Panel>
          </View>
        </View>
      ) : null}
      <BottomNav
        active={shown === 'roster' ? 'roster' : shown === 'inventory' ? 'inventory' : shown === 'setOut' ? 'setOut' : null}
        canSetOut={profile.squad.length > 0}
        settingsReady={SETTINGS_READY}
        onPress={(entry) => {
          if (entry === 'inventory') toggleNav('inventory');
          else if (entry === 'setOut') toggleNav('setOut');
          else if (entry === 'roster') toggleNav('roster');
          else if (entry === 'settings') router.push({ pathname: '/menu', params: { from: 'game' } });
        }}
      />
      {beatCard ? (
        <StoryCard
          cards={beatCard}
          onShow={(card) => useGameStore.getState().updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => setBeatCard(null)}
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
function GuildOverview({ profile, onHero }: { profile: Guild; onHero: (id: string) => void }) {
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
      <Text style={styles.hint}>{profile.roster.heroes.length > 0 && profile.roster.heroes.every((h) => woundsOf(profile, h.id) > 0) ? dishesText.overviewHint : hallOverview.hint}</Text>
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
  tutorial: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  /** Step 2 doesn't dim or block: the site panel below stays open and its build button tappable. */
  tutorialStep2: { backgroundColor: 'transparent', justifyContent: 'flex-end', paddingBottom: 110 },
  tutorialCard: { alignSelf: 'stretch', maxWidth: 360 },
  tutorialHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  tutorialPortrait: { width: 44, height: 44 },
  tutorialTitle: { fontSize: 24, flex: 1 },
  tutorialText: { fontSize: 16, marginBottom: 12 },
});
