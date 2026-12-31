import Svg, { G, Polygon, Rect } from 'react-native-svg';
import { useTranslation } from '../../shared/i18n/useTranslation';

const CREAM = '#FFF1CD';
const NAVY = '#2C3E50';
const RED = '#E8412F';
const GOLD = '#F2B33D';
const GREEN = '#2EB86B';

// Flat pixel-style silhouettes on a 60x40 grid, drawn for the navy ticket stub.
const LANDMARKS = {
  paris: (
    <>
      <G fill={CREAM}>
        <Polygon points="30,3 31,3 32,12 34,20 41,34 36,34 34,29 26,29 24,34 19,34 26,20 29,12" />
        <Rect x="26" y="12" width="8" height="2" />
        <Rect x="24" y="20" width="12" height="2" />
      </G>
      <Polygon points="27,34 28,30 32,30 33,34" fill={NAVY} />
    </>
  ),
  madrid: (
    <>
      <G fill={CREAM}>
        <Polygon points="23,12 30,5 37,12" />
        <Rect x="8" y="12" width="44" height="3" />
        <Rect x="11" y="15" width="38" height="19" />
      </G>
      <G fill={NAVY}>
        <Rect x="14" y="22" width="7" height="12" />
        <Rect x="26.5" y="20" width="7" height="14" />
        <Rect x="39" y="22" width="7" height="12" />
      </G>
    </>
  ),
  sevilla: (
    <>
      <G fill={CREAM}>
        <Rect x="24" y="12" width="12" height="22" />
        <Rect x="26" y="8" width="8" height="4" />
        <Rect x="28" y="4" width="4" height="4" />
        <Rect x="29" y="1" width="2" height="3" />
        <Rect x="12" y="26" width="36" height="8" />
      </G>
      <G fill={NAVY}>
        <Rect x="28" y="15" width="4" height="5" />
        <Rect x="28" y="23" width="4" height="5" />
      </G>
    </>
  ),
  london: (
    <>
      <G fill={CREAM}>
        <Rect x="29.5" y="0" width="1" height="3" />
        <Polygon points="25,10 30,2 35,10" />
        <Rect x="24" y="10" width="12" height="10" />
        <Rect x="25.5" y="20" width="9" height="14" />
        <Rect x="22" y="32" width="16" height="2" />
      </G>
      <G fill={NAVY}>
        <Rect x="27" y="12" width="6" height="6" />
        <Rect x="27.5" y="22" width="1" height="9" />
        <Rect x="29.5" y="22" width="1" height="9" />
        <Rect x="31.5" y="22" width="1" height="9" />
      </G>
      <Rect x="28" y="13" width="4" height="4" fill={GOLD} />
    </>
  ),
  lisbon: (
    <>
      <G fill={CREAM}>
        <Rect x="22" y="12" width="16" height="22" />
        <Rect x="22" y="9" width="3" height="3" />
        <Rect x="28.5" y="9" width="3" height="3" />
        <Rect x="35" y="9" width="3" height="3" />
        <Rect x="27" y="3" width="6" height="6" />
        <Rect x="14" y="28" width="32" height="6" />
      </G>
      <G fill={NAVY}>
        <Rect x="27" y="16" width="6" height="5" />
        <Rect x="27" y="24" width="6" height="5" />
      </G>
      <Rect x="28" y="5" width="4" height="2" fill={RED} />
    </>
  ),
  rome: (
    <>
      <Rect x="7" y="13" width="46" height="21" fill={CREAM} />
      <Polygon points="41,13 53,13 53,19" fill={NAVY} />
      <G fill={NAVY}>
        <Rect x="10" y="16" width="4" height="5" />
        <Rect x="17" y="16" width="4" height="5" />
        <Rect x="24" y="16" width="4" height="5" />
        <Rect x="31" y="16" width="4" height="5" />
        <Rect x="38" y="16" width="4" height="5" />
        <Rect x="10" y="25" width="4" height="7" />
        <Rect x="17" y="25" width="4" height="7" />
        <Rect x="24" y="25" width="4" height="7" />
        <Rect x="31" y="25" width="4" height="7" />
        <Rect x="38" y="25" width="4" height="7" />
        <Rect x="45" y="25" width="4" height="7" />
      </G>
    </>
  ),
  berlin: (
    <>
      <G fill={CREAM}>
        <Rect x="8" y="12" width="44" height="4" />
        <Rect x="12" y="8" width="36" height="4" />
        <Rect x="9" y="30" width="42" height="4" />
        <Rect x="11" y="16" width="4" height="14" />
        <Rect x="20" y="16" width="4" height="14" />
        <Rect x="28" y="16" width="4" height="14" />
        <Rect x="36" y="16" width="4" height="14" />
        <Rect x="45" y="16" width="4" height="14" />
      </G>
      <Rect x="25" y="3" width="10" height="5" fill={RED} />
    </>
  ),
  brussels: (
    <>
      <G fill={CREAM}>
        <Rect x="29" y="9" width="2" height="22" />
        <Polygon points="30,9 31,10 15,18 14,17" />
        <Polygon points="30,9 29,10 45,18 46,17" />
        <Polygon points="15,18 14,19 29,31 30,30" />
        <Polygon points="45,18 46,19 31,31 30,30" />
        <Rect x="26" y="1" width="8" height="8" />
        <Rect x="10" y="14" width="8" height="8" />
        <Rect x="42" y="14" width="8" height="8" />
        <Rect x="26" y="14" width="8" height="8" />
        <Rect x="26" y="29" width="8" height="8" />
      </G>
      <G fill={GOLD}>
        <Rect x="28" y="3" width="4" height="4" />
        <Rect x="12" y="16" width="4" height="4" />
        <Rect x="44" y="16" width="4" height="4" />
        <Rect x="28" y="16" width="4" height="4" />
        <Rect x="28" y="31" width="4" height="4" />
      </G>
    </>
  ),
  reykjavik: (
    <>
      <Polygon points="30,2 32,8 32,14 35,16 35,20 38,22 38,26 41,28 41,34 19,34 19,28 22,26 22,22 25,20 25,16 28,14 28,8" fill={CREAM} />
      <G fill={NAVY}>
        <Rect x="28.5" y="28" width="3" height="6" />
        <Rect x="29" y="10" width="2" height="3" />
      </G>
    </>
  ),
  dublin: (
    <>
      <G fill={GREEN}>
        <Polygon points="29.1,20 30.9,20 31.1,26.5 32.6,30.5 35.4,33 33.8,34.5 30.4,31.5 28.9,27" />
        <Polygon points="30,20.5 23.8,13.2 23.5,8.2 26.5,5.5 28.9,6.3 30,8.2 31.1,6.3 33.5,5.5 36.5,8.2 36.2,13.2" />
        <Polygon points="30.2,20.2 22.8,15 17.8,15.2 15.2,18 16,20.4 17.9,21.2 16,22.4 15.6,25 18.6,27.2 23.5,26.4" />
        <Polygon points="29.8,20.2 37.2,15 42.2,15.2 44.8,18 44,20.4 42.1,21.2 44,22.4 44.4,25 41.4,27.2 36.5,26.4" />
      </G>
      <G fill={NAVY}>
        <Rect x="29.5" y="11.2" width="1" height="6.2" />
        <Polygon points="20.6,21.5 26.7,20.4 26.9,21.4 20.8,22.5" />
        <Polygon points="39.4,21.5 33.3,20.4 33.1,21.4 39.2,22.5" />
      </G>
    </>
  ),
  andorra: (
    <>
      <Rect x="8" y="5" width="7" height="7" fill={GOLD} />
      <Polygon points="3,34 17,13 25,24 36,7 57,34" fill={CREAM} />
      <G fill={NAVY}>
        <Polygon points="26,26 29,21 32,26" />
        <Rect x="27" y="26" width="4" height="8" />
        <Rect x="31" y="29" width="8" height="5" />
      </G>
      <G fill={CREAM}>
        <Rect x="28.3" y="28" width="1.4" height="2.5" />
        <Rect x="34" y="31" width="2" height="3" />
      </G>
    </>
  ),
  monaco: (
    <>
      <G fill={CREAM}>
        <Rect x="8" y="21" width="44" height="13" />
        <Rect x="23" y="14" width="14" height="7" />
        <Polygon points="23,14 30,9 37,14" />
        <Rect x="13" y="10" width="6" height="11" />
        <Rect x="41" y="10" width="6" height="11" />
        <Polygon points="12,10 16,4 20,10" />
        <Polygon points="40,10 44,4 48,10" />
        <Rect x="15.6" y="1" width="0.8" height="3" />
        <Rect x="43.6" y="1" width="0.8" height="3" />
      </G>
      <G fill={NAVY}>
        <Rect x="11" y="25" width="4" height="9" />
        <Rect x="18" y="25" width="4" height="9" />
        <Rect x="28" y="25" width="4" height="9" />
        <Rect x="38" y="25" width="4" height="9" />
        <Rect x="45" y="25" width="4" height="9" />
        <Rect x="14.5" y="13" width="3" height="4" />
        <Rect x="42.5" y="13" width="3" height="4" />
      </G>
      <Rect x="28" y="15" width="4" height="4" fill={GOLD} />
    </>
  ),
  ljubljana: (
    <>
      <G fill={CREAM}>
        <Polygon points="4,34 16,23 44,23 54,34" />
        <Rect x="18" y="15" width="24" height="8" />
        <Rect x="18" y="13" width="3" height="2" />
        <Rect x="23" y="13" width="3" height="2" />
        <Rect x="28" y="13" width="3" height="2" />
        <Rect x="33" y="6" width="7" height="17" />
        <Rect x="32" y="4" width="2" height="2" />
        <Rect x="35.5" y="4" width="2" height="2" />
        <Rect x="39" y="4" width="2" height="2" />
        <Rect x="36.2" y="0" width="0.8" height="4" />
      </G>
      <Rect x="37" y="0" width="4" height="2.5" fill={RED} />
      <G fill={NAVY}>
        <Rect x="20" y="18" width="2.5" height="5" />
        <Rect x="25" y="18" width="2.5" height="5" />
        <Rect x="35.2" y="10" width="2.6" height="4" />
        <Polygon points="26,34 28,27 32,27 34,34" />
      </G>
    </>
  ),
  vaduz: (
    <>
      <G fill={CREAM}>
        <Polygon points="6,34 14,24 46,24 54,34" />
        <Rect x="22" y="15" width="22" height="9" />
        <Polygon points="22,15 26,15 26,12 29,12 29,9 37,9 37,12 40,12 40,15 44,15" />
        <Rect x="11" y="10" width="10" height="14" />
      </G>
      <Polygon points="10,10 16,2 22,10" fill={RED} />
      <G fill={NAVY}>
        <Rect x="14.5" y="13" width="3" height="4" />
        <Rect x="25" y="18" width="3" height="4" />
        <Rect x="31.5" y="18" width="3" height="4" />
        <Rect x="38" y="18" width="3" height="4" />
        <Rect x="31.5" y="11" width="3" height="2.5" />
      </G>
    </>
  ),
  luxembourg: (
    <>
      <G fill={CREAM}>
        <Rect x="3" y="11" width="54" height="3" />
        <Rect x="3" y="14" width="54" height="20" />
      </G>
      <G fill={NAVY}>
        <Polygon points="15,34 15,27 17,22 21,18.5 26,16.5 30,16 34,16.5 39,18.5 43,22 45,27 45,34" />
        <Rect x="6" y="18" width="5" height="16" />
        <Rect x="49" y="18" width="5" height="16" />
      </G>
      <Polygon points="19,34 19,28 21,24 25,21 30,20 35,21 39,24 41,28 41,34 39,34 39,29 37,25.5 34,23.5 30,23 26,23.5 23,25.5 21,29 21,34" fill={CREAM} />
      <Rect x="3" y="8.5" width="54" height="1" fill={GOLD} />
    </>
  ),
  amsterdam: (
    <>
      <G fill={CREAM}>
        <Rect x="9" y="15" width="13" height="19" />
        <Polygon points="9,15 11,15 11,12 13,12 13,9 18,9 18,12 20,12 20,15 22,15" />
        <Rect x="23" y="11" width="14" height="23" />
        <Polygon points="25,11 27,6 33,6 35,11" />
        <Rect x="28.5" y="3" width="3" height="3" />
        <Rect x="38" y="17" width="13" height="17" />
        <Polygon points="38,17 44.5,8 51,17" />
      </G>
      <Rect x="29.4" y="0" width="1.2" height="3" fill={GOLD} />
      <G fill={NAVY}>
        <Rect x="11.5" y="17" width="3" height="4" />
        <Rect x="16.5" y="17" width="3" height="4" />
        <Rect x="11.5" y="24" width="3" height="4" />
        <Rect x="25.5" y="13" width="3" height="4" />
        <Rect x="31.5" y="13" width="3" height="4" />
        <Rect x="25.5" y="20" width="3" height="4" />
        <Rect x="31.5" y="20" width="3" height="4" />
        <Rect x="40.5" y="19" width="3" height="4" />
        <Rect x="45.5" y="19" width="3" height="4" />
        <Rect x="45.5" y="26" width="3" height="4" />
        <Rect x="28.5" y="8" width="3" height="2.5" />
        <Rect x="43" y="12.5" width="3" height="3" />
      </G>
      <Rect x="16.5" y="27" width="3.5" height="7" fill={RED} />
      <G fill={NAVY}>
        <Rect x="28" y="27" width="4" height="7" />
        <Rect x="40.5" y="27" width="3.5" height="7" />
      </G>
    </>
  ),
  copenhagen: (
    <>
      <G fill={CREAM}>
        <Rect x="22" y="22" width="16" height="12" />
        <Rect x="25" y="15" width="10" height="7" />
        <Rect x="25.5" y="12.5" width="9" height="2" />
        <Rect x="26.5" y="10" width="8" height="2" />
        <Rect x="27" y="7.5" width="6" height="2" />
        <Rect x="28" y="5" width="5" height="2" />
        <Rect x="28.5" y="2.5" width="3" height="2" />
      </G>
      <Rect x="29.2" y="0" width="1.6" height="2.5" fill={GOLD} />
      <G fill={NAVY}>
        <Rect x="28" y="25" width="4" height="9" />
        <Rect x="28.5" y="16.5" width="3" height="4" />
        <Rect x="25.5" y="14.5" width="9" height="0.6" />
        <Rect x="26.5" y="12" width="8" height="0.6" />
        <Rect x="27" y="9.5" width="6.5" height="0.6" />
        <Rect x="28" y="7" width="5" height="0.6" />
        <Rect x="28.5" y="4.5" width="4" height="0.6" />
        <Rect x="23" y="23.5" width="2" height="3" />
        <Rect x="35" y="23.5" width="2" height="3" />
      </G>
    </>
  ),
  oslo: (
    <>
      <G fill={CREAM}>
        <Polygon points="6,22 10,22 15,27 45,27 50,22 54,22 47,31 13,31" />
        <Rect x="5" y="18" width="2.5" height="5" />
        <Rect x="5" y="16" width="5" height="2.5" />
        <Rect x="52.5" y="18" width="2.5" height="5" />
        <Rect x="50" y="16" width="5" height="2.5" />
        <Rect x="29.4" y="3" width="1.2" height="24" />
        <Rect x="17" y="6" width="26" height="14" />
      </G>
      <G fill={RED}>
        <Rect x="21.3" y="6" width="4.4" height="14" />
        <Rect x="30" y="6" width="4.4" height="14" />
        <Rect x="38.6" y="6" width="4.4" height="14" />
      </G>
      <Rect x="16" y="5" width="28" height="1.2" fill={CREAM} />
      <G fill={GOLD}>
        <Rect x="17" y="25.5" width="3" height="3" />
        <Rect x="22.5" y="25.5" width="3" height="3" />
        <Rect x="28" y="25.5" width="3" height="3" />
        <Rect x="33.5" y="25.5" width="3" height="3" />
        <Rect x="39" y="25.5" width="3" height="3" />
      </G>
    </>
  ),
  dalahorse: (
    <>
      <G fill={RED}>
        <Rect x="17" y="16" width="25" height="10" />
        <Rect x="17" y="26" width="6" height="8" />
        <Rect x="36" y="26" width="6" height="8" />
        <Polygon points="15,22 17,16 20,16 20,24" />
        <Polygon points="35,16 42,16 47,6 40,6" />
        <Polygon points="40,6 47,6 51,10 51,13 44,13" />
        <Rect x="41" y="2.5" width="2.5" height="4" />
      </G>
      <Rect x="25" y="16" width="9" height="5" fill={CREAM} />
      <G fill={GOLD}>
        <Rect x="26.5" y="17.5" width="6" height="2" />
        <Polygon points="38,13 45,9 45.8,10.4 38.8,14.4" />
      </G>
      <G fill={CREAM}>
        <Rect x="17" y="31" width="6" height="1.2" />
        <Rect x="36" y="31" width="6" height="1.2" />
      </G>
      <Rect x="47" y="8.5" width="1.5" height="1.5" fill={NAVY} />
    </>
  ),
  helsinki: (
    <>
      <G fill={CREAM}>
        <Rect x="7" y="32" width="46" height="2" />
        <Rect x="11" y="29" width="38" height="3" />
        <Rect x="17" y="21" width="26" height="8" />
        <Polygon points="17,21 30,15 43,21" />
        <Rect x="25" y="9" width="10" height="8" />
        <Polygon points="25,9 26,5.5 28.5,3.5 30,3 31.5,3.5 34,5.5 35,9" />
        <Rect x="12" y="18" width="4" height="11" />
        <Polygon points="11.5,18 14,14 16.5,18" />
        <Rect x="44" y="18" width="4" height="11" />
        <Polygon points="43.5,18 46,14 48.5,18" />
      </G>
      <G fill={GOLD}>
        <Rect x="29.5" y="0" width="1" height="3" />
        <Rect x="28.5" y="0.8" width="3" height="0.9" />
      </G>
      <G fill={NAVY}>
        <Rect x="20" y="22" width="1.6" height="7" />
        <Rect x="24" y="22" width="1.6" height="7" />
        <Rect x="28.2" y="22" width="1.6" height="7" />
        <Rect x="32.4" y="22" width="1.6" height="7" />
        <Rect x="36.6" y="22" width="1.6" height="7" />
        <Rect x="40.4" y="22" width="1.6" height="7" />
        <Rect x="27" y="11" width="1.5" height="4" />
        <Rect x="31.5" y="11" width="1.5" height="4" />
      </G>
    </>
  ),
  tampere: (
    <>
      <G fill={CREAM}>
        <Rect x="29" y="13" width="2" height="21" />
        <Polygon points="24,34 28.5,25 31.5,25 36,34" />
        <Rect x="24.5" y="9" width="11" height="3" />
        <Rect x="26.5" y="6.5" width="7" height="2.5" />
        <Polygon points="24.5,12 35.5,12 32,15 28,15" />
        <Rect x="29.6" y="1" width="0.8" height="6" />
      </G>
      <Rect x="29.2" y="0" width="1.6" height="1.6" fill={RED} />
      <G fill={NAVY}>
        <Rect x="25.5" y="10" width="9" height="1" />
        <Polygon points="28,34 29.5,29 30.5,29 32,34" />
      </G>
    </>
  ),
  tallinn: (
    <>
      <G fill={CREAM}>
        <Rect x="13" y="14" width="11" height="20" />
        <Rect x="36" y="14" width="11" height="20" />
      </G>
      <G fill={RED}>
        <Polygon points="11,14 18.5,2 26,14" />
        <Polygon points="34,14 41.5,2 49,14" />
      </G>
      <G fill={CREAM}>
        <Rect x="24" y="22" width="12" height="12" />
        <Rect x="24" y="20" width="2.5" height="2" />
        <Rect x="28.7" y="20" width="2.5" height="2" />
        <Rect x="33.5" y="20" width="2.5" height="2" />
      </G>
      <G fill={NAVY}>
        <Polygon points="27,34 27,28 28.5,26 31.5,26 33,28 33,34" />
        <Rect x="17.5" y="18" width="2" height="4" />
        <Rect x="40.5" y="18" width="2" height="4" />
        <Rect x="17.5" y="26" width="2" height="4" />
        <Rect x="40.5" y="26" width="2" height="4" />
      </G>
      <G fill={GOLD}>
        <Rect x="18" y="0" width="1" height="2.5" />
        <Rect x="41" y="0" width="1" height="2.5" />
      </G>
    </>
  ),
  rakvere: (
    <>
      <G fill={CREAM}>
        <Rect x="17" y="14" width="25" height="11" />
        <Polygon points="28,14 35,9 42,14" />
        <Rect x="42" y="15" width="8" height="8" />
        <Polygon points="42,15 50,15 52,19 50,23 42,23" />
        <Rect x="18" y="25" width="4" height="9" />
        <Rect x="24" y="25" width="3" height="9" />
        <Rect x="34" y="25" width="3" height="9" />
        <Rect x="38" y="25" width="4" height="9" />
        <Rect x="15" y="15" width="2" height="10" />
      </G>
      <G fill={GOLD}>
        <Polygon points="43,15 41,7 43,7 46,15" />
        <Polygon points="47,15 50,7 52,8 50,15" />
      </G>
      <Rect x="47" y="17.5" width="1.5" height="1.5" fill={NAVY} />
    </>
  ),
  riga: (
    <>
      <G fill={CREAM}>
        <Rect x="20" y="29" width="20" height="5" />
        <Rect x="24" y="23" width="12" height="6" />
        <Polygon points="27.5,23 29,9 31,9 32.5,23" />
        <Rect x="29" y="5" width="2" height="4.5" />
        <Polygon points="29,6 27.6,2 28.8,2 30,5 31.2,2 32.4,2 31,6" />
      </G>
      <G fill={GOLD}>
        <Rect x="27" y="0" width="1.6" height="1.6" />
        <Rect x="29.2" y="0" width="1.6" height="1.6" />
        <Rect x="31.4" y="0" width="1.6" height="1.6" />
      </G>
      <Rect x="28" y="25" width="4" height="4" fill={NAVY} />
    </>
  ),
  minsk: (
    <>
      <G fill={CREAM}>
        <Polygon points="21,5 39,5 49,15 49,22 39,32 21,32 11,22 11,15" />
        <Rect x="17" y="32" width="26" height="2" />
      </G>
      <G fill={NAVY}>
        <Rect x="11" y="15" width="38" height="0.8" />
        <Rect x="11" y="21.4" width="38" height="0.8" />
        <Rect x="21" y="5" width="0.8" height="27" />
        <Rect x="38.2" y="5" width="0.8" height="27" />
      </G>
      <G fill={GOLD}>
        <Rect x="24" y="17" width="2" height="3" />
        <Rect x="28" y="17" width="2" height="3" />
        <Rect x="32" y="17" width="2" height="3" />
        <Rect x="36" y="17" width="2" height="3" />
      </G>
    </>
  ),
  kyiv: (
    <>
      <G fill={CREAM}>
        <Rect x="15" y="21" width="30" height="13" />
        <Rect x="27" y="13" width="6" height="8" />
        <Rect x="18" y="16" width="5" height="5" />
        <Rect x="37" y="16" width="5" height="5" />
      </G>
      <G fill={GOLD}>
        <Polygon points="27,13 25.5,9.5 27.5,6 30,2.5 32.5,6 34.5,9.5 33,13" />
        <Polygon points="18,16 17,13.5 18.5,11 20.5,8.5 22.5,11 24,13.5 23,16" />
        <Polygon points="37,16 36,13.5 37.5,11 39.5,8.5 41.5,11 43,13.5 42,16" />
        <Rect x="29.6" y="0" width="0.8" height="3" />
        <Rect x="20.1" y="6" width="0.8" height="3" />
        <Rect x="39.1" y="6" width="0.8" height="3" />
      </G>
      <G fill={NAVY}>
        <Polygon points="27,34 27,28 28.5,26 31.5,26 33,28 33,34" />
        <Rect x="18.5" y="24" width="3" height="5" />
        <Rect x="38.5" y="24" width="3" height="5" />
        <Rect x="29" y="15" width="2" height="4" />
      </G>
    </>
  ),
  chisinau: (
    <>
      <G fill={CREAM}>
        <Rect x="16" y="12" width="28" height="22" />
        <Rect x="14" y="10" width="32" height="3" />
        <Rect x="20" y="5" width="20" height="5" />
        <Rect x="14" y="32" width="32" height="2" />
      </G>
      <Polygon points="24,34 24,23 25.5,19.5 28,17.5 30,17 32,17.5 34.5,19.5 36,23 36,34" fill={NAVY} />
      <Rect x="28" y="6" width="4" height="3" fill={GOLD} />
      <G fill={NAVY}>
        <Rect x="18" y="15" width="2" height="17" />
        <Rect x="40" y="15" width="2" height="17" />
      </G>
    </>
  ),
  bucharest: (
    <>
      <G fill={CREAM}>
        <Rect x="5" y="23" width="50" height="11" />
        <Rect x="11" y="17" width="38" height="6" />
        <Rect x="19" y="11" width="22" height="6" />
        <Rect x="25" y="6" width="10" height="5" />
      </G>
      <G fill={NAVY}>
        <Rect x="8" y="25" width="2" height="3" />
        <Rect x="12" y="25" width="2" height="3" />
        <Rect x="16" y="25" width="2" height="3" />
        <Rect x="20" y="25" width="2" height="3" />
        <Rect x="24" y="25" width="2" height="3" />
        <Rect x="28" y="25" width="2" height="3" />
        <Rect x="32" y="25" width="2" height="3" />
        <Rect x="36" y="25" width="2" height="3" />
        <Rect x="40" y="25" width="2" height="3" />
        <Rect x="44" y="25" width="2" height="3" />
        <Rect x="48" y="25" width="2" height="3" />
        <Rect x="8" y="30" width="2" height="4" />
        <Rect x="12" y="30" width="2" height="4" />
        <Rect x="16" y="30" width="2" height="4" />
        <Rect x="20" y="30" width="2" height="4" />
        <Rect x="24" y="30" width="2" height="4" />
        <Rect x="32" y="30" width="2" height="4" />
        <Rect x="36" y="30" width="2" height="4" />
        <Rect x="40" y="30" width="2" height="4" />
        <Rect x="44" y="30" width="2" height="4" />
        <Rect x="48" y="30" width="2" height="4" />
        <Rect x="14" y="18.5" width="2" height="3" />
        <Rect x="18" y="18.5" width="2" height="3" />
        <Rect x="22" y="18.5" width="2" height="3" />
        <Rect x="26" y="18.5" width="2" height="3" />
        <Rect x="30" y="18.5" width="2" height="3" />
        <Rect x="34" y="18.5" width="2" height="3" />
        <Rect x="38" y="18.5" width="2" height="3" />
        <Rect x="42" y="18.5" width="2" height="3" />
        <Rect x="46" y="18.5" width="2" height="3" />
        <Rect x="22" y="12.5" width="2" height="3" />
        <Rect x="26" y="12.5" width="2" height="3" />
        <Rect x="30" y="12.5" width="2" height="3" />
        <Rect x="34" y="12.5" width="2" height="3" />
        <Rect x="38" y="12.5" width="2" height="3" />
      </G>
      <Rect x="28.5" y="29" width="3" height="5" fill={GOLD} />
      <Rect x="29.6" y="1" width="0.8" height="5" fill={CREAM} />
      <Rect x="30.4" y="1" width="3" height="2" fill={RED} />
    </>
  ),
  sofia: (
    <>
      <G fill={CREAM}>
        <Rect x="12" y="25" width="36" height="9" />
        <Rect x="18" y="19" width="24" height="6" />
        <Rect x="24" y="13" width="12" height="6" />
      </G>
      <G fill={GOLD}>
        <Polygon points="24,13 25,9 27.5,6 30,5 32.5,6 35,9 36,13" />
        <Polygon points="12,25 13,21 16,19 18,19 18,25" />
        <Polygon points="48,25 47,21 44,19 42,19 42,25" />
      </G>
      <Rect x="5" y="15" width="7" height="19" fill={CREAM} />
      <G fill={GOLD}>
        <Polygon points="5,15 8.5,9 12,15" />
        <Rect x="29.6" y="1.5" width="0.8" height="4" />
        <Rect x="8.1" y="5.5" width="0.8" height="4" />
      </G>
      <G fill={NAVY}>
        <Polygon points="27,34 27,29 28.5,27 31.5,27 33,29 33,34" />
        <Rect x="7" y="18" width="3" height="5" />
        <Rect x="26" y="14.5" width="1.5" height="3.5" />
        <Rect x="29.2" y="14.5" width="1.5" height="3.5" />
        <Rect x="32.5" y="14.5" width="1.5" height="3.5" />
        <Rect x="20.5" y="21" width="2" height="3" />
        <Rect x="25" y="21" width="2" height="3" />
        <Rect x="33" y="21" width="2" height="3" />
        <Rect x="37.5" y="21" width="2" height="3" />
        <Rect x="15" y="28" width="2.5" height="4" />
        <Rect x="42.5" y="28" width="2.5" height="4" />
      </G>
    </>
  ),
  tirana: (
    <>
      <G fill={CREAM}>
        <Rect x="36" y="9" width="8" height="25" />
        <Polygon points="35,9 40,3 45,9" />
      </G>
      <Rect x="38" y="11.5" width="4" height="4" fill={GOLD} />
      <G fill={NAVY}>
        <Rect x="39" y="19" width="2" height="4" />
        <Rect x="38.5" y="28" width="3" height="6" />
      </G>
      <G fill={CREAM}>
        <Rect x="12" y="22" width="20" height="12" />
        <Polygon points="14,22 15.5,17.5 19,15 22,14.5 25,15 28.5,17.5 30,22" />
        <Rect x="6" y="9" width="2.6" height="25" />
        <Polygon points="5.3,9 7.3,2 9.3,9" />
        <Rect x="5.3" y="15" width="4" height="1.4" />
      </G>
      <Rect x="21.6" y="11.5" width="0.8" height="3" fill={GOLD} />
      <G fill={NAVY}>
        <Polygon points="19.5,34 19.5,28 22,25.5 24.5,28 24.5,34" />
        <Rect x="14.5" y="25" width="2.5" height="4" />
        <Rect x="27" y="25" width="2.5" height="4" />
      </G>
    </>
  ),
  athens: (
    <>
      <G fill={CREAM}>
        <Polygon points="7,12 30,3 53,12" />
        <Rect x="7" y="12" width="46" height="3" />
        <Rect x="5" y="30" width="50" height="2" />
        <Rect x="3" y="32" width="54" height="2" />
        <Rect x="9" y="15" width="3" height="15" />
        <Rect x="14.57" y="15" width="3" height="15" />
        <Rect x="20.14" y="15" width="3" height="15" />
        <Rect x="25.71" y="15" width="3" height="15" />
        <Rect x="31.28" y="15" width="3" height="15" />
        <Rect x="36.85" y="15" width="3" height="15" />
        <Rect x="42.42" y="15" width="3" height="15" />
        <Rect x="47.99" y="15" width="3" height="15" />
      </G>
      <Polygon points="14,11 30,5 46,11" fill={NAVY} />
      <Polygon points="19,11 30,7 41,11" fill={CREAM} />
    </>
  ),
};

// Narrow towers leave most of the grid empty, so they are drawn larger: the
// view box is cropped to the middle 40 columns and the drawing grows taller.
const TALL = new Set(['paris', 'london', 'reykjavik', 'dublin', 'copenhagen', 'tampere', 'riga']);
const TALL_ZOOM = 1.5;

const CityLandmark = ({ name, width = 150 }) => {
  const { t } = useTranslation();
  const artwork = LANDMARKS[name];
  if (!artwork) return null;
  const zoom = TALL.has(name) ? TALL_ZOOM : 1;
  const columns = 60 / zoom;

  return (
    <Svg
      width={width}
      height={((width * 2) / 3) * zoom}
      viewBox={`${(60 - columns) / 2} 0 ${columns} 40`}
      accessibilityLabel={t('hud.landmark.a11y', { name })}
    >
      {artwork}
    </Svg>
  );
};

export default CityLandmark;
