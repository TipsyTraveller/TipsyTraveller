import {Alert, StyleSheet, Text, TouchableOpacity, View} from "react-native";
import { BADGE_OPTIONS } from '../../shared/storage/userSettings';
import { useTranslation } from '../../shared/i18n/useTranslation';

export default function PlayerBox ({
    name,
    badge,
    isLeader,
    hasDevice,
    onRemovePlayer,
    onMovePlayer,
    onAssignLeader,
    moveTargets = [],
    canManage,
}) {
    const { t } = useTranslation();
    const badgeInfo = BADGE_OPTIONS.find((option) => option.id === badge) || BADGE_OPTIONS[0];
    const handleMovePlayer = () => {
        Alert.alert(
            t('lobby.player.moveTitle', { name }),
            t('lobby.player.moveMessage'),
            [
                ...moveTargets.map((teamKey) => ({
                    text: `Team ${teamKey.replace('team', '')}`,
                    onPress: () => onMovePlayer(teamKey),
                })),
                { text: t('common.cancel'), style: 'cancel' },
            ]
        );
    };

    return (
        <View style={ style.playerBoxContainer }>
            <Text style={style.badgeEmoji}>{badgeInfo.emoji}</Text>
            <Text style={ style.text }>
                { name }
            </Text>

            {isLeader && (
                <Text style={style.leaderText}>{t('lobby.player.leader')}</Text>
            )}
            {canManage && (
                <View style={style.actions}>
                    {!isLeader && hasDevice && (
                        <TouchableOpacity
                            accessibilityLabel={t('lobby.player.makeLeaderLabel', { name })}
                            accessibilityRole="button"
                            onPress={onAssignLeader}
                            style={style.actionButton}
                        >
                            <Text style={style.actionText}>{t('lobby.player.lead')}</Text>
                        </TouchableOpacity>
                    )}
                    {moveTargets.length > 0 && (
                        <TouchableOpacity
                            accessibilityLabel={t('lobby.player.moveLabel', { name })}
                            accessibilityRole="button"
                            onPress={handleMovePlayer}
                            style={style.actionButton}
                        >
                            <Text style={style.actionText}>{t('lobby.player.move')}</Text>
                        </TouchableOpacity>
                    )}
                    {!isLeader && (
                <TouchableOpacity
                    accessibilityLabel={t('lobby.player.removeLabel', { name })}
                    accessibilityRole="button"
                    hitSlop={8}
                    style={style.removePlayerContainer}
                    onPress={onRemovePlayer}
                >
                    <Text style={style.removeText}>X</Text>
                </TouchableOpacity>
                    )}
                </View>
            )}
        </View>
    )
}  

const style = StyleSheet.create({
    playerBoxContainer: {
        backgroundColor: "rgba(247, 108, 94, .56)",
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,

        flexDirection: 'row',
        alignItems: 'center',
    },
    text: {
        fontSize: 16,
        fontFamily: "dogicapixel"
    },
    badgeEmoji: {
        fontSize: 16,
        marginRight: 6,
    },
    removePlayerContainer: {
        marginLeft: 10,
        minWidth: 20,
        alignItems: 'center',
    },
    removeText: {
        color: '#8B1116',
        fontFamily: 'dogicapixelbold',
        fontSize: 13,
    },
    leaderText: {
        marginLeft: 10,
        color: '#2C3E50',
        fontFamily: 'dogicapixelbold',
        fontSize: 7,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 8,
        gap: 5,
    },
    actionButton: {
        minWidth: 22,
        minHeight: 22,
        paddingHorizontal: 4,
        borderRadius: 5,
        backgroundColor: 'rgba(255, 255, 255, 0.7)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        color: '#2C3E50',
        fontFamily: 'dogicapixelbold',
        fontSize: 7,
    },

})
