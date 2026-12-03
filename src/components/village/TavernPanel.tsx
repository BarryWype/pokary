import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { HeroDetails } from '@/components/HeroDetails';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { StoryCard } from '@/components/StoryCard';
import { Text } from '@/components/Text';
import { dishesText } from '@/content/dishes';
import { actOneFx, fightFx, guildFx, workshopFx } from '@/content/fx';
import { familyById, type FamilyId } from '@/content/families';
import { heroClasses } from '@/content/heroes';
import { itemById } from '@/content/lookup';
import { rosterCapByInnTier } from '@/content/roster';
import { portraits, storyCards, storyRules, storySequences, tavernBoarded, tavernCellarExplore, teaseCard, type StoryCardDef } from '@/content/story';
import { traitById } from '@/content/traits';
import { innRenovations, renovationIcon, villageNames, workshopGate } from '@/content/village';
import { heroFamilyTags } from '@/game/families/families';
import { innCellar } from '@/game/locations';
import { claimRecruit, hireRecruit, recruitCost, rosterCap, rosterFull } from '@/game/profile';
import type { Recruit } from '@/game/roster/recruit';
import { markCardSeen } from '@/game/story';
import { anyWounded, canWashUp, sinkTeaseLine } from '@/game/taverns/dishes';
import { cookNeed } from '@/game/taverns/kitchen';
import { deliverLarder, larderNeed } from '@/game/taverns/larder';
import { healAll, healAllCost, healAllProvisions, healAllProvisionsCost, woundCounts } from '@/game/taverns/heal';
import { heroStats } from '@/game/team/team';
import type { ConsumableDef } from '@/game/types';
import { hasWorkshop, markWorkshopUnlocksShown } from '@/game/village/build';
import { canAfford, costLine, costParts } from '@/game/village/costs';
import { useGameStore } from '@/store/gameStore';
import { bronze, sheet, ui } from '@/theme';

type Props = {
  /** The ✕ closes back to the roster. */
  onClose: () => void;
};

/**
 * The tavern panel. Before Odda: boarded up, nothing to do. After: Odda's
 * healing row on top, then the renovation row, the free recruit (once, after
 * the first run banked past the rescue) and the new faces looking for work.
 */
export function TavernPanel({ onClose }: Props) {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const renovateInn = useGameStore((s) => s.renovateInn);
  const fx = useFxQueue();
  // Odda stopping the player at the kitchen when the guild can pay: one teasing card, then a glint on the heal row.
  const [tease, setTease] = useState<StoryCardDef | null>(null);
  // Odda's kitchen cards, played once when the larder fills (delivered here or already done and unseen).
  const [kitchenCards, setKitchenCards] = useState(false);

  // First time this panel opens after the workshop stands: a one-off glint over the row it unlocked.
  useEffect(() => {
    const ws = useGameStore.getState().profile?.buildings.workshop;
    if (ws?.state === 'built' && !ws.unlocksShown) {
      fx.play('reno-glint', workshopFx.unlockGlint);
      updateProfile(markWorkshopUnlocksShown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return null;
  // The larder filled (here or already done and unseen): Odda's kitchen cards play once.
  if (profile.story.flags.kitchenOpen && !profile.story.seenCards.includes('kitchen-1') && !kitchenCards) setKitchenCards(true);

  // Before Odda the inn is boarded up: the escape card's line. While its cellar is uncleared, the first run starts here
  // (to the squad screen, as the Dungeons card does), so a new player finds it by tapping the inn.
  if (!profile.story.flags.oddaRescued) {
    const cellar = innCellar(profile);
    return (
      <>
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.inn}</Text>
          <Button small title="✕" accessibilityLabel="Close the tavern" onPress={onClose} />
        </View>
        <Panel>
          <Text style={styles.renoTitle}>{tavernBoarded.title}</Text>
          <Text style={styles.muted}>{tavernBoarded.line}</Text>
        </Panel>
        {cellar ? (
          <Panel>
            <Text style={styles.renoTitle}>{cellar.name}</Text>
            <Text style={styles.muted}>{tavernCellarExplore.line}</Text>
            <Button
              title={tavernCellarExplore.button}
              disabled={profile.squad.length === 0}
              onPress={() => router.navigate({ pathname: '/squad', params: { location: cellar.id } })}
            />
          </Panel>
        ) : null}
      </>
    );
  }

  const offer = profile.freeRecruit && !profile.freeRecruit.claimed ? profile.freeRecruit.offer : null;
  const full = rosterFull(profile);
  const cost = recruitCost(profile);
  const next = innRenovations.find((r) => r.toTier === profile.innTier + 1);
  const workshop = hasWorkshop(profile);
  const kitchen = profile.story.flags.kitchenOpen;
  const wounds = woundCounts(profile);
  const healAllPrice = healAllCost(profile);
  const canAffordHeal = profile.gold >= healAllPrice.price;
  const mealPrice = healAllProvisionsCost(profile);
  const canAffordMeal = kitchen && mealPrice > 0 && (profile.materials.provisions ?? 0) >= mealPrice;
  const larder = larderNeed(profile);
  /** Why the hire button in a recruit's details is greyed, if it is. */
  const whyNot = (price: number) => (full ? 'The roster is full.' : profile.gold < price ? `Not enough gold: you have ${profile.gold}.` : undefined);

  const renovate = () => {
    const before = profile.innTier;
    renovateInn();
    const after = useGameStore.getState().profile?.innTier;
    if (after !== undefined && after !== before) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  /** Heal the whole guild for gold: the heal effect staggered over the row per healed hero, and a spend burst over the button. */
  const heal = () => {
    const woundedIds = profile.roster.heroes.filter((h) => (profile.wounds[h.id] ?? 0) > 0).map((h) => h.id);
    updateProfile((p) => healAll(p));
    woundedIds.forEach((id, i) => setTimeout(() => fx.play(`heal-${id}`, fightFx.heal), i * 60));
    fx.play('heal-spend', guildFx.spend);
  };
  /** Heal the whole guild with a hot meal (provisions): same effects, a brass burst over the meter. */
  const healMeal = () => {
    const woundedIds = profile.roster.heroes.filter((h) => (profile.wounds[h.id] ?? 0) > 0).map((h) => h.id);
    updateProfile((p) => healAllProvisions(p));
    woundedIds.forEach((id, i) => setTimeout(() => fx.play(`heal-${id}`, fightFx.heal), i * 60));
    fx.play('heal-spend', guildFx.spend);
  };
  /** Hand meat over to Odda: a brass burst over the larder meter, sized to what moves across. */
  const give = () => {
    const before = profile.materials.meat ?? 0;
    updateProfile((p) => deliverLarder(p));
    const after = useGameStore.getState().profile;
    const moved = after ? before - (after.materials.meat ?? 0) : 0;
    if (moved > 0) fx.play('larder-give', actOneFx.larderGive);
    // The larder full: the kitchen opens — the renovation burst over the inn, and Odda's cards play on the hall.
    if (after && after.story.flags.kitchenOpen && !profile.story.flags.kitchenOpen) {
      fx.play('larder-done', actOneFx.larderDone);
      setKitchenCards(true);
    }
  };
  /** Cook all the banked meat into provisions: the larder's burst over the kitchen row. */
  const cook = () => {
    const before = profile.materials.meat ?? 0;
    useGameStore.getState().cook();
    const after = useGameStore.getState().profile;
    if (after && before - (after.materials.meat ?? 0) > 0) fx.play('larder-give', actOneFx.larderGive);
  };
  // The heal effects waiting over the row, one anchor per wounded hero.
  const woundedFx = profile.roster.heroes
    .filter((h) => (profile.wounds[h.id] ?? 0) > 0)
    .map((h, i) => fx.fxAt(`heal-${h.id}`, { style: { left: 24 + i * 30, top: 34 } }));

  /** The kitchen row: washing up when the guild is broke; when it can pay, Odda's card instead and a glint on the heal row. */
  const washUp = () => {
    if (canWashUp(profile)) {
      router.push('/dishes');
    } else {
      setTease(teaseCard(sinkTeaseLine(profile)));
      setTimeout(() => fx.play('heal-glint', guildFx.navGlint), 350);
    }
  };

  return (
    <>
      <View style={styles.header}>
        <Text style={styles.heading}>{villageNames.inn}</Text>
        <Button small title="✕" accessibilityLabel="Close the tavern" onPress={onClose} />
      </View>
      {wounds.wounded > 0 ? (
        <Panel>
          <View style={styles.renoRow}>
            <View style={styles.portrait}>
              <Image source={portraits.odda} style={styles.portraitImg} resizeMode="contain" fadeDuration={0} />
            </View>
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>Odda’s care</Text>
              <Text style={styles.muted}>
                {wounds.knockedOut > 0
                  ? `${wounds.wounded} wounded · ${wounds.knockedOut} knocked out`
                  : `${wounds.wounded} wounded`}
              </Text>
            </View>
            <View>
              <Button
                small
                accessibilityLabel={`Heal all for ${healAllPrice.price} gold`}
                title={`Heal all · ${healAllPrice.price}g`}
                disabled={!canAffordHeal}
                onPress={heal}
              />
              {kitchen && mealPrice > 0 ? (
                <Button
                  small
                  accessibilityLabel={`Heal all with a hot meal for ${mealPrice} provisions`}
                  title={`Heal all · ${mealPrice} provisions`}
                  disabled={!canAffordMeal}
                  onPress={healMeal}
                />
              ) : null}
              <View style={styles.priceRow}>
                <Text style={[styles.fullPrice, !canAffordHeal && styles.bad]}>{`${healAllPrice.full}g`}</Text>
              </View>
              <View pointerEvents="none" style={styles.renoFx}>
                {fx.fxAt('heal-spend', { style: styles.fxFoot })}
                {fx.fxAt('heal-glint', { style: styles.fxFoot })}
                {woundedFx}
              </View>
            </View>
          </View>
        </Panel>
      ) : null}
      {kitchen || larder.give > 0 || larder.needed > 0 ? (
        <Panel>
          <View style={styles.renoRow}>
            <View style={styles.portrait}>
              <Image source={portraits.odda} style={styles.portraitImg} resizeMode="contain" fadeDuration={0} />
            </View>
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>Odda’s larder</Text>
              <View style={styles.meter}>
                <View style={[styles.meterFill, { width: `${Math.min(100, (profile.story.quests.larder.delivered / storyRules.larderGoal) * 100)}%` }]} />
              </View>
              <Text style={styles.muted}>{`${profile.story.quests.larder.delivered} / ${storyRules.larderGoal} meat`}</Text>
            </View>
            {!larder.done && larder.give > 0 ? (
              <View>
                <Button
                  small
                  accessibilityLabel={`Give ${larder.give} meat to Odda`}
                  title={`Give ${larder.give} meat`}
                  onPress={give}
                />
                <View pointerEvents="none" style={styles.renoFx}>
                  {fx.fxAt('larder-give', { style: styles.fxFoot })}
                  {fx.fxAt('larder-done', { style: styles.fxFoot })}
                </View>
              </View>
            ) : null}
          </View>
        </Panel>
      ) : null}
      {kitchen ? (
        <Panel>
          <View style={styles.renoRow}>
            <View style={styles.portrait}>
              <Image source={portraits.odda} style={styles.portraitImg} resizeMode="contain" fadeDuration={0} />
            </View>
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>Odda’s kitchen</Text>
              <Text style={styles.muted}>{`Cook ${cookNeed(profile).meat} meat → ${cookNeed(profile).provisions} provisions`}</Text>
            </View>
            <View>
              <Button
                small
                accessibilityLabel={`Cook ${cookNeed(profile).meat} meat into ${cookNeed(profile).provisions} provisions`}
                title={`Cook ${cookNeed(profile).meat} meat → ${cookNeed(profile).provisions} provisions`}
                disabled={cookNeed(profile).provisions <= 0}
                onPress={cook}
              />
              <View pointerEvents="none" style={styles.renoFx}>
                {fx.fxAt('larder-give', { style: styles.fxFoot })}
              </View>
            </View>
          </View>
        </Panel>
      ) : null}
      {anyWounded(profile) ? (
        <Panel>
          <View style={styles.renoRow}>
            <ItemSlot state="ready" icon={require('../../../assets/icons/alchemy/bowl-grey-ash.png')} size={44} accessibilityLabel={dishesText.washOfferTitle} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{dishesText.washOfferTitle}</Text>
              <Text style={styles.muted}>{dishesText.washOfferLine}</Text>
            </View>
            <Button small accessibilityLabel="Wash up" title={dishesText.washButton} onPress={washUp} />
          </View>
        </Panel>
      ) : null}
      {next ? (
        <Panel>
          <View style={[styles.renoRow, !workshop && styles.dimmed]}>
            <ItemSlot state={workshop ? 'ready' : 'locked'} icon={renovationIcon} size={44} accessibilityLabel={next.title} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{`${next.title} · Room for ${rosterCapByInnTier[next.toTier]} heroes`}</Text>
              <Text style={styles.muted}>{workshop ? next.description : workshopGate.note}</Text>
            </View>
            {workshop ? (
              <View>
                <Button
                  small
                  accessibilityLabel={`Renovate: ${next.title}`}
                  title={costLine(next.cost)}
                  disabled={!canAfford(profile, next.cost)}
                  onPress={renovate}
                />
                <View style={styles.priceRow}>
                  {costParts(profile, next.cost).map((part) => (
                    <Text key={part.label} style={[styles.price, part.short && styles.bad]}>
                      {part.label}
                    </Text>
                  ))}
                </View>
              </View>
            ) : (
              <Button small title={workshopGate.locked} disabled onPress={() => {}} accessibilityLabel={`${next.title}, locked`} />
            )}
          </View>
          <View pointerEvents="none" style={styles.renoFx}>
            {fx.fxAt('reno-glint', { style: styles.fxFoot })}
          </View>
        </Panel>
      ) : (
        <Panel>
          <Text style={styles.muted}>The inn is restored · Nothing left to repair, for now.</Text>
        </Panel>
      )}
      {full ? (
        <Text style={styles.full}>{`The roster is full (${profile.roster.heroes.length} / ${rosterCap(profile)}). ${next ? 'Renovate the inn to make room.' : 'Make room to hire.'}`}</Text>
      ) : null}
      {offer ? (
        <>
          <Text style={styles.subHeading}>A free recruit</Text>
          <View style={styles.chip}>
            <Text style={styles.chipText}>One free recruit after your first run: pick one</Text>
          </View>
          {offer.map(({ hero, gear }, i) => (
            <RecruitRow
              key={hero.id}
              recruit={{ hero, gear }}
              button="Hire · free"
              label={`Hire ${hero.name} for free`}
              disabled={full}
              reason={whyNot(0)}
              onHire={() => updateProfile((p) => claimRecruit(p, i))}
            />
          ))}
        </>
      ) : null}
      {/* The regular offer opens only once the kitchen is. */}
      {kitchen ? (
        <>
          <View>
            <Text style={styles.subHeading}>Looking for work</Text>
            {/* The one-off glint when the kitchen opens the hiring row. */}
            <View pointerEvents="none" style={styles.hireGlint}>
              {fx.fxAt('hire-glint', { style: styles.fxFoot })}
            </View>
          </View>
          {profile.tavern.offer.length > 0 ? (
            profile.tavern.offer.map(({ hero, gear }, i) => {
              const hired = profile.tavern.hired[i];
              return (
                <RecruitRow
                  key={hero.id}
                  recruit={{ hero, gear }}
                  button={hired ? 'Hired' : `${cost} gold`}
                  label={hired ? `${hero.name} hired` : `Hire ${hero.name} for ${cost} gold`}
                  disabled={hired || full || profile.gold < cost}
                  reason={hired ? `${hero.name} already joined the guild.` : whyNot(cost)}
                  dimmed={hired}
                  fx={fx.fxAt(`r${i}`, { style: styles.fxFoot })}
                  onHire={() => {
                    updateProfile((p) => hireRecruit(p, i));
                    // A puff of dust on the card as the recruit joins.
                    fx.play(`r${i}`, guildFx.hire);
                  }}
                />
              );
            })
          ) : (
            <Text style={styles.muted}>No one’s looking for work yet.</Text>
          )}
        </>
      ) : null}
      <View style={styles.footer}>
        <Text style={styles.footerText}>{`Roster ${profile.roster.heroes.length} / ${rosterCap(profile)}`}</Text>
        <Text style={styles.footerText}>{kitchen ? 'New faces after your next run' : 'Hiring opens with the kitchen'}</Text>
      </View>
      {tease ? <StoryCard cards={[tease]} onDone={() => setTease(null)} /> : null}
      {kitchenCards ? (
        <StoryCard
          cards={storySequences.kitchen.map((id) => storyCards[id])}
          onShow={(card) => updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => {
            setKitchenCards(false);
            fx.play('hire-glint', guildFx.navGlint);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * A recruit: portrait, name, trait, and their price. Tapping the row or the
 * price opens their details (stats, gear, special, trait) with Hire and
 * Cancel: nobody joins on a single tap.
 */
function RecruitRow({
  recruit,
  button,
  label,
  disabled,
  reason,
  dimmed,
  fx,
  onHire,
}: {
  recruit: Recruit;
  /** The price on the row and on the Hire button. */
  button: string;
  /** The Hire button's accessibility label. */
  label: string;
  disabled: boolean;
  /** Why Hire is greyed, shown in the details. */
  reason?: string;
  dimmed?: boolean;
  /** An effect playing over the portrait, not dimmed with the card. */
  fx?: ReactNode;
  onHire: () => void;
}) {
  const { hero } = recruit;
  const heroClass = heroClasses[hero.classId];
  const trait = traitById[hero.trait];
  const [open, setOpen] = useState(false);
  const tags = Object.entries(heroFamilyTags({ gear: recruit.gear }, hero)) as [FamilyId, number][];
  const consumable = hero.equipment.consumable ? itemById[hero.equipment.consumable] : null;
  const consumables = [consumable, hero.equipment.potion ? itemById[hero.equipment.potion] : null].filter(
    (c): c is ConsumableDef => !!c && c.slot === 'consumable',
  );
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${hero.name}: details`} onPress={() => setOpen(true)} style={[styles.recruit, dimmed && styles.dimmed]}>
        <View style={styles.portrait}>
          <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={36} />
        </View>
        <View style={styles.lines}>
          <Text style={styles.name}>{`${hero.name} · ${heroClass.name}, level ${hero.level}`}</Text>
          <View style={styles.chipRow}>
            <View style={styles.traitChip}>
              <Text style={styles.traitChipText}>{trait.name}</Text>
            </View>
            {tags.map(([family, count]) => (
              <View key={family} style={styles.tagChip} accessibilityLabel={`${familyById[family].name} tag ×${count}`}>
                <GameIcon emoji={familyById[family].emoji} icon={familyById[family].icon} size={14} />
                <Text style={styles.traitChipText}>{count > 1 ? `${familyById[family].name} ×${count}` : familyById[family].name}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.muted}>{trait.description}</Text>
        </View>
        <Button small title={button} disabled={dimmed} onPress={() => setOpen(true)} accessibilityLabel={`${hero.name}: ${button}, see details`} />
      </Pressable>
      {fx ? (
        <View pointerEvents="none" style={styles.portraitFx}>
          {fx}
        </View>
      ) : null}
      <Dialog
        visible={open}
        onClose={() => setOpen(false)}
        title={hero.name}
        emoji={heroClass.emoji}
        icon={heroClass.icon}
        frameKey={`recruit|${hero.id}`}
        closeLabel="Cancel"
      >
        {open ? (
          <>
            <ScrollView style={styles.detailsScroll}>
              <Text style={styles.detailsSub}>{`${heroClass.name}, level ${hero.level}`}</Text>
              <HeroDetails
                classId={hero.classId}
                stats={heroStats({ gear: recruit.gear }, hero)}
                traitId={hero.trait}
                specialId={hero.special}
                equipment={hero.equipment}
                gear={recruit.gear}
                consumables={consumables}
              />
            </ScrollView>
            {disabled && reason ? <Text style={styles.full}>{reason}</Text> : null}
            <Button
              title={button === 'Hired' || button.startsWith('Hire') ? button : `Hire · ${button}`}
              disabled={disabled}
              accessibilityLabel={label}
              onPress={() => {
                setOpen(false);
                onHire();
              }}
            />
          </>
        ) : null}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22 },
  subHeading: { fontSize: 16, color: ui.textMuted },
  renoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  renoLines: { flex: 1, gap: 2 },
  renoTitle: { fontSize: 18 },
  renoFx: { position: 'absolute', left: '50%', top: 0 },
  chip: { alignSelf: 'flex-start', backgroundColor: ui.surfaceSelected, borderWidth: 1, borderColor: bronze.body, paddingHorizontal: 8, paddingVertical: 1, marginBottom: 6 },
  chipText: { fontSize: 13, color: bronze.highlight },
  portraitImg: { width: 44, height: 44 },
  priceRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  price: { fontSize: 12, color: ui.textMuted },
  fullPrice: { fontSize: 12, color: ui.textMuted, textDecorationLine: 'line-through' },
  bad: { color: ui.danger },
  meter: { height: 6, backgroundColor: ui.outline, borderWidth: 1, borderColor: bronze.shadow },
  meterFill: { height: '100%', backgroundColor: bronze.highlight },
  recruit: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.rim, padding: 8 },
  dimmed: { opacity: 0.45 },
  portraitFx: { position: 'absolute', left: 8 + 25, top: 8 + 50 },
  fxFoot: { left: 0, top: 0 },
  hireGlint: { position: 'absolute', right: 0, top: -6 },
  portrait: { width: 50, height: 50, backgroundColor: ui.surfaceSelected, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: 3 },
  name: { fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  traitChip: { borderWidth: 1, borderColor: sheet.emptyDash, paddingHorizontal: 6 },
  traitChipText: { fontSize: 11, color: ui.text },
  tagChip: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderColor: bronze.body, paddingHorizontal: 4 },
  muted: { color: ui.textMuted, fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  footerText: { fontSize: 12, color: ui.textMuted },
  full: { color: ui.danger, fontSize: 13, marginBottom: 6 },
  detailsScroll: { flexShrink: 1 },
  detailsSub: { fontSize: 15, color: ui.textMuted },
});
