import {
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View
} from "react-native";
import { useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {ref, get, child} from "firebase/database";
import { db } from "../../firebaseConfig";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getProfile, saveActiveGameId } from "../shared/storage/userSettings";
//COMPONENTS
import Button from "../shared/components/Button/Button"
import Header from "../shared/components/Header/Header";
import MainAnimation from "../shared/components/MainAnimation/MainAnimation";
import InputField from "../shared/components/InputField/InputField";
import NumberInput from "../shared/components/NumberInput/NumberInput";
import { joinRoomTransaction, restoreHostConnection } from "../Lobby/lobbyService";
import { getRoomRoute } from "../shared/roomNavigation";
import { useTranslation } from "../shared/i18n/useTranslation";

export default function JoinGame ({ navigation, route }) {
    const [gamePin, setGamePin] = useState(route?.params?.pin || '');
    const [userName, setUserName] = useState('');
    const [isJoining, setIsJoining] = useState(false);
    const userNameInputRef = useRef(null);
    const { t } = useTranslation();

    useEffect(() => {
        getProfile().then((profile) => {
            if (profile?.name) {
                setUserName(profile.name);
            }
        });
    }, []);

    const handleJoin = async () => {
        if (gamePin.length !== 4 || isJoining){
            if (!isJoining) Alert.alert(t('joinGame.missingDetailsTitle'), t('joinGame.missingPin'));
            return;
        }

        Keyboard.dismiss();
        setIsJoining(true);
        try {
            const snapshot = await get(child(ref(db),`games/${gamePin}`));

            if(snapshot.exists()){
                const gameSettings = snapshot.val();
                
                // Check if game has expired (10 minutes)
                if (gameSettings.disconnectedAt) {
                    const tenMinutes = 10 * 60 * 1000;
                    if (Date.now() - gameSettings.disconnectedAt > tenMinutes) {
                        Alert.alert(t('common.error'), t('joinGame.expired'));
                        return;
                    }
                }
                
                let deviceID = await AsyncStorage.getItem('deviceID');
                if (!deviceID) {
                    deviceID = Math.random().toString(36).substring(2) + Date.now().toString(36);
                    await AsyncStorage.setItem('deviceID', deviceID);
                }

                if (gameSettings.hostDeviceID === deviceID) {
                    await restoreHostConnection({ gameID: gamePin, gameData: gameSettings, deviceID });
                }
                
                const profile = await getProfile();
                const joinResult = await joinRoomTransaction({
                    gameID: gamePin,
                    deviceID,
                    name: userName.trim(),
                    badge: profile.badge,
                    profileId: profile.isPersistent ? profile.profileId : null,
                });
                if (joinResult.ok) {
                    await saveActiveGameId(gamePin);
                    const [playersSnapshot, currentGameSnapshot] = await Promise.all([
                        get(ref(db, `players/${gamePin}`)), get(ref(db, `games/${gamePin}`)),
                    ]);
                    const roomRoute = getRoomRoute({
                        gameID: gamePin,
                        gameData: currentGameSnapshot.val() || gameSettings,
                        teamMembers: playersSnapshot.val(),
                    });
                    navigation.navigate(roomRoute.name, roomRoute.params);
                } else {
                    Alert.alert(t('joinGame.couldNotJoinTitle'), joinResult.message);
                }
            }
            else {
                //console.log("game not found");
                Alert.alert(t('common.error'), t('joinGame.invalidGameId'));
            }
        } catch (error) {
            console.log("error joining game", error);
            Alert.alert(t('joinGame.couldNotJoinGameTitle'), t('common.checkConnection'));
        } finally {
            setIsJoining(false);
        }
    }
    return(
        <SafeAreaView style={style.mainContainer}>
            <Header
                showBackButton={ true }
                navigation={ navigation }
            />
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={style.keyboardView}
            >
                <ScrollView
                    contentContainerStyle={style.content}
                    keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <MainAnimation compact />

                    <View style={ style.lowerContainer }>
                        <View style={ style.inputContainer}>
                            <Text style={ style.inputLabel }>{t('joinGame.enterPin')}</Text>
                            <NumberInput
                                placeholder={t('joinGame.pinPlaceholder')}
                                value={ gamePin }
                                setValue={ setGamePin }
                                onSubmitEditing={() => userNameInputRef.current?.focus()}
                            />
                        </View>
                        <View style={ style.inputContainer}>
                            <Text style={ style.inputLabel }>{t('common.enterUsername')}</Text>
                            <InputField
                                inputRef={userNameInputRef}
                                placeholder={t('common.username')}
                                value={ userName }
                                setValue={ setUserName }
                                onSubmitEditing={handleJoin}
                            />
                        </View>

                        <Button
                            buttonCopy={isJoining ? t('joinGame.joining') : t('joinGame.join')}
                            disabled={isJoining || gamePin.length !== 4}
                            handlePress={ handleJoin }
                        />
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    )

}

const style = StyleSheet.create({
    mainContainer: {
        backgroundColor: "#FAF3E0",
        flex: 1,
    },
    keyboardView: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "space-between",
        paddingBottom: 24,
    },
    lowerContainer:{
        width: "90%",
        maxWidth: 520,
        paddingBottom: 12,
    },
    inputContainer: {
        paddingBottom: 24,
    },
    inputLabel: {
        fontSize: 18,
        textTransform: "uppercase",
        fontFamily: "dogicapixel",
        borderBottomColor:  "#111111",
        borderBottomWidth: 1,
        paddingBottom: 5,
    },

})

