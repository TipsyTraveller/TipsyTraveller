import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import SnowCap from '../../../shared/christmas/SnowCap';

export default function OptionButton ({ ButtonCopy, onPress, color, icon}){

  const [isPressed, setIsPressed] = useState(false);

  
  return (
    <TouchableOpacity 
      accessibilityRole="button"
      style={ [
        style.buttonContainer,
          { backgroundColor: color },
        isPressed && style.buttonPressed
      ]} 
      onPress={ onPress }
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}      
      >
      <SnowCap inset={14} />
      {icon ? <View style={ style.icon }>{ icon }</View> : null}
      <Text style={ style.buttonCopy } >{ ButtonCopy}</Text>
    </TouchableOpacity>
  );
};

const style = StyleSheet.create({
    buttonContainer: {
      width: "100%",

      alignItems: "center",
      justifyContent: "center",
      minHeight: 72,
      borderRadius: 18,
      marginBottom: 14,
      shadowColor: '#111111',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        // Android Shadow
        elevation: 8,
    },
    icon: {
      position: 'absolute',
      left: 18,
    },
    buttonCopy: {
      color: "#2C3E50",
      fontSize: 18,
      fontWeight: 600,
        fontFamily: "dogicapixelbold",
    },
    buttonPressed: {
      backgroundColor: "#1BA39C",
      transform: [{ scale: 0.95 }],
      opacity: 1
    },
})
