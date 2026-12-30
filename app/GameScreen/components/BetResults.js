import { StyleSheet, Text, View } from 'react-native';

/** How the bets on the last challenge ended. */
export default function BetResults({ large = false, lines = [], results = null }) {
  const items = Array.isArray(results) && results.length ? results : null;

  return (
    <View pointerEvents="none" style={large ? styles.overlay : styles.inline}>
      <View style={[styles.box, large ? styles.boxLarge : styles.boxInline]}>
        <View style={[styles.header, large && styles.headerLarge]}>
          <Text style={[styles.heading, large && styles.headingLarge]}>GOKUITSLAG</Text>
        </View>
        {items ? (
          <View style={[styles.list, large && styles.listLarge]}>
            {items.map((item, index) => (
              <View
                key={`${item.teamId || item.teamLabel}-${index}`}
                style={[
                  styles.item,
                  index > 0 && styles.itemDivider,
                  large && styles.itemLarge,
                ]}
              >
                <View style={styles.row}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={[styles.team, large && styles.teamLarge]}
                  >
                    {item.teamLabel || item.teamId}
                  </Text>
                  <View style={[styles.badge, item.won ? styles.badgeWon : styles.badgeLost, large && styles.badgeLarge]}>
                    <Text style={[styles.badgeText, large && styles.badgeTextLarge]}>
                      {item.won ? 'JUIST' : 'FOUT'}
                    </Text>
                  </View>
                </View>
                <View style={styles.row}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={[styles.drinker, large && styles.drinkerLarge]}
                  >
                    {item.name}
                  </Text>
                  <View style={[styles.sipsBadge, large && styles.sipsBadgeLarge]}>
                    <Text style={[styles.sipsText, large && styles.sipsTextLarge]}>
                      {`🍺 ${item.sips}`}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.list}>
            {lines.map((line, index) => (
              <Text
                key={`${line}-${index}`}
                style={[styles.fallbackLine, index > 0 && styles.itemDivider, large && styles.fallbackLineLarge]}
              >
                {`🍺 ${line}`}
              </Text>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 14,
    zIndex: 850,
    elevation: 85,
    alignItems: 'center',
  },
  inline: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  box: {
    backgroundColor: '#FFF1CD',
    borderColor: '#111111',
    borderWidth: 3,
    borderRadius: 12,
    overflow: 'hidden',
  },
  boxInline: {
    alignSelf: 'stretch',
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  boxLarge: {
    minWidth: 300,
    maxWidth: '90%',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  header: {
    alignItems: 'center',
    paddingBottom: 5,
    marginBottom: 5,
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(17, 17, 17, 0.16)',
  },
  headerLarge: {
    paddingBottom: 8,
    marginBottom: 8,
  },
  heading: {
    fontFamily: 'dogicapixelbold',
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 0.6,
    color: '#2C3E50',
  },
  headingLarge: {
    fontSize: 13,
    lineHeight: 18,
  },
  list: {
    gap: 6,
  },
  listLarge: {
    gap: 10,
  },
  item: {
    gap: 4,
  },
  itemLarge: {
    gap: 6,
  },
  itemDivider: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(17, 17, 17, 0.14)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  team: {
    flexShrink: 1,
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '700',
    color: '#111111',
  },
  teamLarge: {
    fontSize: 16,
    lineHeight: 20,
  },
  badge: {
    flexShrink: 0,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeLarge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeWon: {
    backgroundColor: '#147A74',
  },
  badgeLost: {
    backgroundColor: '#C8243B',
  },
  badgeText: {
    fontSize: 8.5,
    lineHeight: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#FFFFFF',
  },
  badgeTextLarge: {
    fontSize: 11,
    lineHeight: 14,
  },
  drinker: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: '#2C3E50',
  },
  drinkerLarge: {
    fontSize: 15,
    lineHeight: 20,
  },
  sipsBadge: {
    flexShrink: 0,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: '#F5C451',
    borderWidth: 1.5,
    borderColor: '#111111',
  },
  sipsBadgeLarge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  sipsText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    color: '#111111',
  },
  sipsTextLarge: {
    fontSize: 14,
    lineHeight: 18,
  },
  fallbackLine: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: '#111111',
    textAlign: 'left',
  },
  fallbackLineLarge: {
    fontSize: 15,
    lineHeight: 21,
  },
});
