import React from "react";
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import SantaHat from "../../christmas/SantaHat";

const LOTTIE_COMPOSITION_WIDTH = 2430;
// The globe layers are positioned around x=1023 and the static foreground around x=1040.
// Center their shared visual midpoint rather than the transparent composition bounds.
const LOTTIE_ARTWORK_CENTER_X = 1032;

export default function MainAnimationLayout({ children, compact = false }) {
    const { width, height } = useWindowDimensions();
    const isTablet = (
        (Boolean(Platform.isPad) || Math.min(width, height) >= 600 || (Platform.OS === "web" && width >= 768)) &&
        width >= 600
    );
    const containerSize = Math.min(width - 32, compact ? 270 : 400, height * (compact ? 0.34 : 0.44));
    const containerHeight = isTablet ? containerSize + (compact ? 12 : 20) : containerSize;
    const animationWidth = containerSize * 1.18;
    const animationHeight = animationWidth * (2092 / 2430);
    // On a phone the name sits under the globe in two lines. "TRAVELLER" is about 9.4 times
    // as wide as its font size, so the size follows the artwork and both lines stay equal.
    const baseTitleSize = compact ? 28 : 40;
    const titleSize = isTablet ? baseTitleSize : Math.min(baseTitleSize, Math.floor(containerSize / 9.4));
    const titleSizeStyle = titleSize < baseTitleSize && {
        fontSize: titleSize,
        lineHeight: Math.round(titleSize * 1.25),
    };
    const artworkOffsetX = animationWidth * (
        (LOTTIE_COMPOSITION_WIDTH / 2 - LOTTIE_ARTWORK_CENTER_X) / LOTTIE_COMPOSITION_WIDTH
    );

    return (
        <View
            style={[
                styles.animationContainer,
                {
                    width: isTablet ? "100%" : containerSize,
                    height: containerHeight,
                },
            ]}
        >
            <View
                style={[
                    styles.animationImage,
                    {
                        width: animationWidth,
                        height: animationHeight,
                        top: -containerSize * 0.25,
                        left: "50%",
                        transform: [{ translateX: -animationWidth / 2 + artworkOffsetX }],
                    },
                ]}
            >
                {children}
            </View>
            <SantaHat
                width={containerSize * 0.23}
                rotate={16}
                style={{ left: "50%", top: 0 }}
            />
            <View
                style={[
                    styles.titleContainer,
                    isTablet && (compact ? styles.tabletCompactTitleContainer : styles.tabletTitleContainer),
                    { bottom: isTablet ? (compact ? 4 : 8) : (compact ? 14 : 24) },
                ]}
            >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.appName, compact && styles.compactAppName, !isTablet && styles.phoneAppName, titleSizeStyle]}>TIPSY</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.appName, compact && styles.compactAppName, !isTablet && styles.phoneAppName, titleSizeStyle]}>TRAVELLER</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    animationContainer: {
        overflow: "hidden",
        marginBottom: 0,
        alignItems: "center",
    },
    animationImage: {
        position: "absolute",
        overflow: "hidden",
    },
    // Full width, so the name is measured against the artwork and not against its own text.
    titleContainer: {
        alignItems: "center",
        position: "absolute",
        left: 0,
        right: 0,
    },
    tabletTitleContainer: {
        flexDirection: "row",
        left: 0,
        right: 0,
        justifyContent: "center",
        alignItems: "center",
        gap: 16,
    },
    tabletCompactTitleContainer: {
        flexDirection: "row",
        left: 0,
        right: 0,
        justifyContent: "center",
        alignItems: "center",
        gap: 12,
    },
    appName: {
        color: "#2C3E50",
        fontSize: 40,
        textAlign: "center",
        lineHeight: 50,
        fontFamily: "dogicapixelbold",
    },
    compactAppName: {
        fontSize: 28,
        lineHeight: 34,
    },
    phoneAppName: {
        alignSelf: "stretch",
    },
});
