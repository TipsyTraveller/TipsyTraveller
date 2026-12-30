import { TouchableOpacity, Text, StyleSheet } from "react-native"
import { useTranslation } from "../../i18n/useTranslation"

export default function BackButton ({ navigation, onPress }) {
    const { t } = useTranslation();

    return(
         <TouchableOpacity
            accessibilityLabel={t('common.goBack')}
            accessibilityRole="button"
            hitSlop={8}
            style={ styles.buttonContainer }
            onPress={onPress || (() => navigation.goBack())}
         >
            <Text style={ styles.buttonText }>{'<'} {t('common.back')}</Text>
        </TouchableOpacity>
    )
}

const styles = StyleSheet.create({
    buttonContainer: {
        backgroundColor: "#C4C4C4",
        minWidth: 78,
        minHeight: 40,
        paddingHorizontal: 12,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 8,
    },
    buttonText: {
        color: "#111111",
        fontSize: 9,
        fontWeight: "bold",
        fontFamily: "dogicapixel",
    },
})
