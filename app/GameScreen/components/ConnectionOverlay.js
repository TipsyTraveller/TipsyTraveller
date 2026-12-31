import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../shared/i18n/useTranslation';

const ConnectionOverlay = ({
  activeLeader,
  canClaimHost = false,
  castButton = null,
  fullscreenButton = null,
  isConnected,
  isHost,
  isLoading,
  isOpen,
  isRoomExpired,
  leaders = [],
  connectedPlayers = [],
  localDeviceID,
  onLeave,
  onToggle,
  onReturnHome,
  onReplaceLeader,
  onTransferHost,
  presenceLoaded = true,
  roomCode,
  roomMeta,
}) => {
  const insets = useSafeAreaInsets();
  const { t, language } = useTranslation();
  const [pendingHost, setPendingHost] = useState(null);

  const status = useMemo(() => {
    if (isRoomExpired) return { label: t('hud.connection.roomExpired'), tone: 'danger' };
    if (!isConnected) return { label: t('hud.connection.offline'), tone: 'danger' };
    if (isLoading) return { label: t('hud.connection.reconnecting'), tone: 'warning' };
    if (roomMeta?.disconnectedAt) return { label: t('hud.connection.hostDisconnected'), tone: 'warning' };
    if (presenceLoaded && activeLeader && !activeLeader.connected) {
      return { label: t('hud.connection.leaderDisconnected', { name: activeLeader.name }), tone: 'warning' };
    }
    return null;
  }, [activeLeader, isConnected, isLoading, isRoomExpired, language, presenceLoaded, roomMeta?.disconnectedAt]);

  const transferCandidates = leaders.filter((leader) => (
    leader.connected && leader.deviceID !== localDeviceID
  ));

  const transfer = async (deviceID) => {
    if (pendingHost) return;
    setPendingHost(deviceID);
    try {
      await onTransferHost?.(deviceID);
    } finally {
      setPendingHost(null);
    }
  };

  const disconnectedLeaders = leaders.filter((leader) => !leader.connected);

  if (isRoomExpired) {
    return (
      <View style={styles.expiredBackdrop}>
        <View style={styles.expiredCard}>
          <Text style={styles.expiredTitle}>{t('hud.connection.roomExpired')}</Text>
          <Text style={styles.expiredText}>
            {t('hud.connection.expiredText')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onReturnHome}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryButtonText}>{t('hud.connection.returnHome')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.positioner, { right: insets.right + 10, top: insets.top + 8 }]}
    >
      <View style={styles.topRow}>
        {status && (
          <View style={[styles.statusPill, status.tone === 'danger' && styles.statusDanger]}>
            <Text style={styles.statusText}>{status.label}</Text>
          </View>
        )}
        {castButton}
        {fullscreenButton}
        <Pressable
          accessibilityLabel={t('hud.connection.menuA11y')}
          accessibilityRole="button"
          onPress={onToggle}
          style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
        >
          <Text style={styles.menuButtonText}>{isOpen ? t('hud.connection.close') : t('hud.connection.game')}</Text>
        </Pressable>
      </View>

      {isOpen && (
        <View style={styles.panel}>
          {roomCode && (
            <View style={styles.pinRow}>
              <Text style={styles.pinLabel}>{t('hud.connection.gamePin')}</Text>
              <Text selectable style={styles.pinValue}>{roomCode}</Text>
            </View>
          )}
          <Text style={styles.panelTitle}>{t('hud.connection.connections')}</Text>
          {leaders.map((leader) => (
            <View key={`${leader.teamId}-${leader.deviceID}`} style={styles.leaderRow}>
              <View style={[styles.dot, leader.connected ? styles.dotOnline : styles.dotOffline]} />
              <View style={styles.leaderCopy}>
                <Text numberOfLines={1} style={styles.leaderName}>{leader.name}</Text>
                <Text style={styles.leaderMeta}>{t('hud.connection.leaderMeta', { team: leader.teamId.toUpperCase() })}</Text>
              </View>
              {isHost && leader.deviceID !== localDeviceID && leader.connected && (
                <Pressable
                  accessibilityLabel={t('hud.connection.transferA11y', { name: leader.name })}
                  accessibilityRole="button"
                  disabled={Boolean(pendingHost)}
                  onPress={() => transfer(leader.deviceID)}
                  style={({ pressed }) => [styles.transferButton, pressed && styles.pressed]}
                >
                  <Text style={styles.transferText}>
                    {pendingHost === leader.deviceID ? t('hud.connection.transferring') : t('hud.connection.makeHost')}
                  </Text>
                </Pressable>
              )}
            </View>
          ))}

          {isHost && transferCandidates.length === 0 && (
            <Text style={styles.helperText}>{t('hud.connection.needLeader')}</Text>
          )}
          {canClaimHost && (
            <Pressable
              accessibilityLabel={t('hud.connection.takeOverA11y')}
              accessibilityRole="button"
              disabled={Boolean(pendingHost)}
              onPress={() => transfer(localDeviceID)}
              style={({ pressed }) => [styles.replacementButton, pressed && styles.pressed]}
            >
              <Text style={styles.replacementButtonText}>
                {pendingHost === localDeviceID ? t('hud.connection.takingOver') : t('hud.connection.takeOver')}
              </Text>
            </Pressable>
          )}
          {isHost && disconnectedLeaders.map((leader) => {
            const replacements = connectedPlayers.filter((player) => (
              player.teamId === leader.teamId && player.playerId !== leader.playerId
            ));
            if (!replacements.length) return null;
            return (
              <View key={`replacements-${leader.teamId}`} style={styles.replacementSection}>
                <Text style={styles.replacementTitle}>{t('hud.connection.replaceTitle', { name: leader.name.toUpperCase() })}</Text>
                {replacements.map((player) => (
                  <Pressable
                    key={player.playerId}
                    accessibilityLabel={t('hud.connection.makeLeaderA11y', { name: player.name, team: leader.teamId })}
                    accessibilityRole="button"
                    onPress={() => onReplaceLeader?.({ teamId: leader.teamId, playerId: player.playerId })}
                    style={({ pressed }) => [styles.replacementButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.replacementButtonText}>{t('hud.connection.makeLeader', { name: player.name.toUpperCase() })}</Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
          {status && !isRoomExpired && (
            <Text style={styles.helperText}>
              {t('hud.connection.helper')}
            </Text>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={onLeave}
            style={({ pressed }) => [styles.leaveButton, pressed && styles.pressed]}
          >
            <Text style={styles.leaveText}>{t('hud.connection.leave')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  positioner: { position: 'absolute', zIndex: 30, alignItems: 'flex-end' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusPill: {
    backgroundColor: '#E89B19', borderColor: '#111111', borderRadius: 7, borderWidth: 1,
    paddingHorizontal: 9, paddingVertical: 7,
  },
  statusDanger: { backgroundColor: '#C94A4A' },
  statusText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 7 },
  menuButton: {
    backgroundColor: '#FFF1CD', borderColor: '#2C3E50', borderRadius: 8, borderWidth: 1,
    paddingHorizontal: 11, paddingVertical: 8,
  },
  menuButtonText: { color: '#2C3E50', fontFamily: 'dogicapixelbold', fontSize: 7 },
  panel: {
    backgroundColor: '#FFF1CD', borderColor: '#2C3E50', borderRadius: 12, borderWidth: 1,
    marginTop: 7, padding: 12, width: 310,
  },
  pinRow: {
    alignItems: 'center', borderBottomColor: 'rgba(44,62,80,0.18)',
    borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row',
    justifyContent: 'space-between', marginBottom: 10, paddingBottom: 10,
  },
  pinLabel: { color: '#596676', fontFamily: 'dogicapixelbold', fontSize: 7 },
  pinValue: { color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 15, letterSpacing: 2 },
  panelTitle: { color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 9, marginBottom: 8 },
  leaderRow: {
    alignItems: 'center', borderTopColor: 'rgba(44,62,80,0.18)', borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row', minHeight: 42, paddingVertical: 6,
  },
  dot: { borderColor: '#2C3E50', borderRadius: 5, borderWidth: 1, height: 9, marginRight: 7, width: 9 },
  dotOnline: { backgroundColor: '#1BA36F' },
  dotOffline: { backgroundColor: '#C94A4A' },
  leaderCopy: { flex: 1, minWidth: 0 },
  leaderName: { color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 8 },
  leaderMeta: { color: '#596676', fontFamily: 'dogicapixel', fontSize: 6, marginTop: 3 },
  transferButton: {
    backgroundColor: '#1BA39C', borderColor: '#111111', borderRadius: 6, borderWidth: 1,
    paddingHorizontal: 8, paddingVertical: 7,
  },
  transferText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 6 },
  helperText: { color: '#596676', fontFamily: 'dogicapixel', fontSize: 6, lineHeight: 10, marginTop: 8 },
  replacementSection: {
    borderTopColor: 'rgba(44,62,80,0.18)', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8, paddingTop: 8,
  },
  replacementTitle: { color: '#A73535', fontFamily: 'dogicapixelbold', fontSize: 6, marginBottom: 6 },
  replacementButton: {
    alignItems: 'center', backgroundColor: '#E89B19', borderColor: '#111111', borderRadius: 6,
    borderWidth: 1, marginTop: 4, paddingVertical: 7,
  },
  replacementButtonText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 6 },
  leaveButton: {
    alignItems: 'center', borderColor: '#A73535', borderRadius: 7, borderWidth: 1,
    marginTop: 11, paddingVertical: 9,
  },
  leaveText: { color: '#A73535', fontFamily: 'dogicapixelbold', fontSize: 7 },
  primaryButton: {
    backgroundColor: '#1BA39C', borderColor: '#111111', borderRadius: 8, borderWidth: 1,
    marginTop: 16, paddingHorizontal: 20, paddingVertical: 12,
  },
  primaryButtonText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 8 },
  pressed: { opacity: 0.72 },
  expiredBackdrop: {
    ...StyleSheet.absoluteFill, alignItems: 'center', backgroundColor: 'rgba(16,24,34,0.78)',
    justifyContent: 'center', zIndex: 50,
  },
  expiredCard: {
    alignItems: 'center', backgroundColor: '#FFF1CD', borderColor: '#111111', borderRadius: 14,
    borderWidth: 2, maxWidth: 460, padding: 24, width: '72%',
  },
  expiredTitle: { color: '#A73535', fontFamily: 'dogicapixelbold', fontSize: 14 },
  expiredText: {
    color: '#2C3E50', fontFamily: 'dogicapixel', fontSize: 8, lineHeight: 14,
    marginTop: 12, textAlign: 'center',
  },
});

export default ConnectionOverlay;
