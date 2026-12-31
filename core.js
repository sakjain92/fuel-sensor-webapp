// Pure logic of the phone app: UI strings, formatters, status mapping, validation, fill-report helpers, package header.
// No DOM, no Bluetooth: the node tests import this file directly. Ported from the 1.2.5 dashboard (web/index.html CORE).
// Customer-facing text never mentions cycles, bugs or tracker internals. Every UI string lives in STRINGS (Hindi later).

export const STRINGS = {
  en: {
    lang: 'en',
    pageTitle: 'MRM Fuel Sensor',
    appTitle: 'Fuel sensor',
    unitL: 'L',
    unitMm: 'mm',
    ofCap: 'of {c} L',
    rawAdc: 'Raw ADC Value: {v}/{m}',
    rawTable: 'Litres → Raw ADC Value table',
    rawTableHint: 'A linear 0-{m} scale: 0 is empty, {m} is this tank’s capacity ({c} L). Recalculates if the tank capacity changes.',
    rawTableL: 'Litres',
    rawTableR: 'Raw ADC Value',
    updatedNow: 'Updated just now',
    updatedAgo: 'Updated {t} ago',
    lastUpd: 'Last update {t} ago',
    st_steady: 'Level steady',
    st_moving: 'Fuel level changing',
    st_checking: 'Checking the level. It may still change.',
    st_holding: 'Fuel moving or splashing. Showing the last steady level.',
    st_starting: 'Just started. Showing the last saved level.',
    st_no_radar: 'Radar not responding. Showing the last level.',
    st_safe_mode: 'Sensor fault. Showing the last saved level.',
    st_unknown: 'Status: {s}',
    noteSaved: 'Showing the last saved level',
    noteNone: 'No level measured yet',
    // Firmware 4.0.1 and later: no level until the fuel level calibration is done, and none while there is no radar reading.
    // (source "none": the numbers read 0 and are never shown as a level)
    st_not_calibrated: 'Fuel level not calibrated',
    st_no_reading: 'No radar reading. No level is shown.',
    stn_starting: 'Starting. The level appears within 2 minutes. · शुरू हो रहा है। लेवल 2 मिनट के अंदर दिखेगा।',
    stn_no_radar: 'Radar not responding. No level is shown.',
    stn_safe_mode: 'Sensor fault. No level is shown.',
    noteNotCal: 'An installer with a calibration approval must do the fuel level calibration on the Maintenance page.',
    noValue: '–',
    noLevel: 'NO FUEL LEVEL · डीज़ल का लेवल नहीं मिल रहा',
    instGo: 'Go on with the installation · इंस्टॉलेशन आगे बढ़ाएँ',
    fillNow: 'Fill fuel now · अभी डीज़ल भरें',
    instRuns: 'NO FUEL LEVEL: an installation is running · इंस्टॉलेशन चल रहा है',
    rawAdcNone: 'Raw ADC Value: –',
    warnTitle: 'Recalibration recommended',
    warn_1: 'The level after a power-on did not match the saved level well.',
    warn_2: 'The level after an unreadable stretch did not match the level before it well.',
    warn_4: 'The level went outside the tank.',
    warn_8: 'There was no reading for some minutes.',
    warnHint: 'The level keeps working. This notice goes away only with a new fuel level calibration.',
    warnWho: 'An installer with a calibration approval does it on the Maintenance page.',
    details: 'Device details',
    d_mac: 'Sensor ID (MAC)',
    d_fw: 'Firmware version',
    d_build: 'Build',
    d_site: 'Site ID',
    d_siteLoc: 'Site location',
    d_temp: 'Sensor temperature',
    d_tilt: 'Tilt',
    d_uptime: 'Running for',
    d_pwr: 'Power interruptions',
    d_tank: 'Tank L × W × H',
    d_lpmm: 'Litres per mm',
    d_health: 'Health',
    na: 'not reported',
    notSet: 'not set',
    degC: '{v} °C',
    tilt: 'Tilt {v}°',
    tiltSides: 'along the X axis {x}° · along the Y axis {y}°',
    tiltWait: 'Tilt: measuring…',
    tiltRow: '{v}° (X axis {x}°, Y axis {y}°)',
    tiltRowWait: 'measuring…',
    tankDims: '{l} × {w} × {h} mm',
    tankDefault: 'default',
    tankCustom: 'custom',
    var_debug: 'Debug',
    var_production: 'Production',
    hf_ok: 'All normal',
    hf_safe: 'Safe mode',
    hf_trial: 'New firmware on trial',
    hf_crash: 'Crash report stored',
    hf_radar: 'Radar link down',
    hf_reset: 'Last start after {r}',
    rr_unknown: 'unknown',
    rr_poweron: 'power on',
    rr_ext: 'reset pin',
    rr_sw: 'software restart',
    rr_panic: 'crash',
    rr_int_wdt: 'watchdog',
    rr_task_wdt: 'watchdog',
    rr_wdt: 'watchdog',
    rr_deepsleep: 'wake from sleep',
    rr_brownout: 'power dip',
    rr_sdio: 'SDIO reset',
    dur_s: '{s} s',
    dur_m: '{m} min',
    dur_hm: '{h} h {m} min',
    dur_dh: '{d} d {h} h',
    wait_ms: '{m} min {s} s',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],

    // Connect screen and Bluetooth
    demoTag: 'Demo',
    cn_title: 'Connect to the sensor',
    cn_sensor: 'Sensor',
    cn_help: 'Stand close to the sensor and make sure the sensor is powered on. Press Connect, then choose this sensor in the list.',
    cn_helpAny: 'Stand close to the sensor and make sure the sensor is powered on. Press Connect, then choose your sensor in the list.',
    cn_btn: 'Connect',
    cn_again: 'Connect again',
    cn_choosing: 'Choose the sensor in the list…',
    cn_connecting: 'Connecting to the sensor…',
    cn_starting: 'Starting…',
    cn_demo: 'Demo mode: a simulated sensor. No Bluetooth is used.',
    cn_chromeA: 'For the best experience,',
    cn_chromeB: 'open this page in Google Chrome',
    cn_h1: 'The sensor can talk to one phone at a time.',
    cn_h2: 'If it doesn\'t show up in the list:',
    cn_h2a: 'Disconnect the other phone first.',
    cn_h2b: 'Make sure the sensor is powered on.',
    cn_h3: 'If Chrome asks to turn on Location, or to allow Nearby devices, say yes. Android needs it to find the sensor.',
    ce_cancelled: 'No sensor was chosen. Press Connect and pick the sensor in the list.',
    ce_off: 'Bluetooth is switched off. Turn it on in the phone settings and try again.',
    ce_notfound: 'The sensor was not found. Move closer. If another phone is connected to it, disconnect that phone first.',
    ce_failed: 'Could not connect. Move closer to the sensor and try again.',
    ce_blocked: 'Bluetooth is not allowed on this page. Check the site permissions in Chrome.',
    ce_notsensor: 'This device does not look like an MRM fuel sensor.',
    ce_proto: 'This sensor speaks a newer version of the protocol. Reload this page to get the latest version of the app.',
    ce_minapp: 'This sensor needs a newer version of the app. Reload this page to get the latest version.',
    unsupported: 'For the best experience, open this page in Google Chrome on an Android phone.',
    unsupportedId: 'Sensor {id}',
    bt_lost: 'Bluetooth connection lost.',
    bt_lostHint: 'Move closer to the sensor, then reconnect. Maintenance approval ends when the connection drops.',
    bt_reconnect: 'Reconnect',
    bt_reconnecting: 'Reconnecting…',
    bt_reconnectFail: 'Could not reconnect yet. Move closer and try again.',
    bt_disconnect: 'Disconnect from the sensor',
    bt_disconnectNote: 'The sensor talks to one phone at a time. Disconnect when you are done.',
    bt_label: 'Bluetooth',
    bt_off: 'disconnected',
    bt_connected: 'connected',
    bt_signal: 'signal {s} ({d} dBm)',
    bt_signalShort: 'signal {s}',
    bt_signalNone: 'signal not measured',
    bt_sig_strong: 'strong',
    bt_sig_good: 'good',
    bt_sig_weak: 'weak',
    bt_sig_veryweak: 'very weak',
    bt_phy_2M: 'fast (2M)',
    bt_phy_1M: 'standard (1M)',
    bt_phy_coded: 'long range',
    bt_phy_unknown: 'radio {p}',

    // Protocol error codes (PROTOCOL.md 3.4)
    errNet: 'No answer from the sensor. Check the Bluetooth connection and try again.',
    errGone: 'The Bluetooth connection to the sensor was lost.',
    e_bad_request: 'The sensor did not understand the request. Reload the page and try again.',
    e_unknown_cmd: 'This sensor does not support that function.',
    e_line_too_long: 'The request was too long for the sensor.',
    e_too_big: 'The sensor’s answer was too long to send.',
    e_bad_input: 'The sensor did not accept that value. Check it and try again.',
    e_no_session: 'Maintenance approval has ended. Get approval again to continue.',
    e_grant: 'Your approval does not allow this.',
    e_format: 'This is not a complete reply code.',
    e_wrong: 'Wrong code.',
    e_locked: 'Too many wrong codes. The sensor is locked for a while.',
    e_no_challenge: 'This code is no longer valid. Get a new code and send it to IT.',
    e_store: 'The sensor could not save this. Try again.',
    e_confirm: 'The reset was not confirmed.',
    e_busy: 'The sensor is busy (an update is running, or it is still starting). Try again in a moment.',
    e_no_dump: 'There is no crash report on the sensor.',
    e_link_mode: 'Turn off long-range mode first.',
    e_other: 'The sensor reported a problem: {m}',

    // Maintenance and login
    maint: 'Maintenance',
    maintOpen: 'Maintenance (unlocked)',
    back: 'Back',
    maintTitle: 'Maintenance',
    loginIntro: 'Changing settings or firmware needs approval from your IT team. Send them this code.',
    step1: 'Send this code to IT',
    step2: 'Paste the reply from IT',
    codeWait: 'Getting the code…',
    codeFail: 'No answer from the sensor.',
    retry: 'Try again',
    sensorId: 'Sensor {m}',
    copy: 'Copy code',
    copied: 'Copied',
    copyHold: 'Press and hold the code, then choose Copy.',
    share: 'Share',
    shWa: 'WhatsApp',
    shSms: 'SMS',
    shMail: 'Email',
    shareText: 'MRM fuel sensor {m}, maintenance code:\n{c}',
    shareSubj: 'Fuel sensor maintenance code',
    respPh: 'Paste the reply code here',
    respCount: '{n} of 104 characters',
    respFull: 'Complete reply code',
    respEmpty: 'Paste the reply from IT first.',
    respShort: 'This reply looks incomplete: {n} of 104 characters. Copy the whole reply from IT. To send it anyway, press Unlock again.',
    respBad: 'This reply has characters that are not in a code. Check it. To send it anyway, press Unlock again.',
    unlock: 'Unlock',
    checking: 'Checking…',
    lg_wrong: 'Wrong code. Check that IT signed this exact code, and paste their whole reply. After 5 wrong tries the sensor makes you wait 15 minutes.',
    lg_locked: 'Too many wrong codes. The sensor is locked for a while.',
    lg_service: 'This is an approval for service work. It does not open maintenance here.',
    lg_noChal: 'This code is no longer valid. Get a new code and send it to IT.',
    lg_format: 'This is not a complete reply code. Copy the whole reply from IT and paste it again.',
    lockWait: 'Locked. You can try again in {t}.',
    newCode: 'Get a new code',
    newCodeQ: 'A new code replaces this one. A reply that IT made for the old code will no longer work.',
    newCodeYes: 'Get new code',
    newSame: 'This code is still current, so a reply IT made for it still works. A new code can be made in {t}.',
    demoReply: 'Demo mode: the reply code is {c}',
    cancel: 'Cancel',
    sessEnded: 'Session ended. Get approval again to continue.',
    unlocked: 'Maintenance unlocked',
    sessLeft: 'Time left: {t}',
    sessNote: 'Access ends after 15 minutes without use, and when the Bluetooth connection drops.',
    grantIs: 'This approval allows: {g}.',
    g_settings: 'tank size, site details, fuel totals',
    g_firmware: 'firmware update',
    g_older: 'older firmware',
    g_calibration: 'fuel level calibration',
    g_none: 'viewing only',
    finish: 'Finish',
    tankTitle: 'Tank size',
    tankNow: 'Now: {d}',
    dimL: 'Length (mm)',
    dimW: 'Width (mm)',
    dimH: 'Height (mm)',
    dim_l: 'Length',
    dim_w: 'Width',
    dim_h: 'Height',
    dimErr: '{f}: {m}',
    dimE_empty: 'enter a size in mm',
    dimE_num: 'enter a number',
    dimE_range: 'enter 10 to 10000 mm',
    tankPrev: '{p} L per mm',
    tankPrevCap: '{p} L per mm · full tank {c} L',
    save: 'Save',
    saving: 'Saving…',
    tankSaved: 'Saved. The litres shown now use this tank size.',
    capTitle: 'Tank capacity',
    capNow: 'Now: {c} L. The fuel bar, the percentage and the Raw ADC Value use this as a full tank.',
    capLabel: 'Capacity (litres)',
    capErr_empty: 'enter the capacity in litres',
    capErr_num: 'enter a number',
    capErr_range: 'enter 10 to 5000 litres',
    capSaved: 'Saved. The fuel bar now uses this capacity.',
    capDefault: 'Use default (240 L)',
    tankFail: 'Not saved: {e}',
    useDefault: 'Use default (calibrated Eicher tank)',
    defaultQ: 'Go back to the calibrated Eicher tank size?',
    defaultYes: 'Use default',

    siteTitle: 'Site',
    siteNow: 'Site ID now: {v}',
    siteLabel: 'Site ID (up to 16 characters)',
    siteSave: 'Save site ID',
    siteClear: 'Clear site ID',
    siteEmpty: 'Type a site ID, or press Clear site ID to remove it.',
    siteSaved: 'Site ID saved.',
    siteCleared: 'Site ID cleared.',
    siteFail: 'Not saved: {e}',
    siteE_long: 'Use at most 16 characters.',
    siteE_char: 'Use letters, numbers, spaces and - _ . / only.',
    siteE_first: 'The first character must be a letter or a number.',
    siteHint: 'Letters, numbers, spaces and - _ . / only. The first character is a letter or a number. Spaces at the end are removed.',
    locTitle: 'Site location',
    locNow: 'Location now: {v}',
    locHint: 'Stand at the sensor. The location goes into every fill report and is shown to IT.',
    locUse: 'Use my location',
    locGetting: 'Getting your location…',
    locFix: 'Position {lat}, {lon} (±{a} m)',
    locWeak: 'The position is only accurate to ±{a} m. Move to open sky and try again, or save it anyway.',
    locSave: 'Save this location',
    locSaved: 'Site location saved.',
    locFail: 'Not saved: {e}',
    loc_denied: 'Location is switched off or not allowed for this page.',
    loc_unavailable: 'No position was found. Move to open sky and try again.',
    loc_timeout: 'Finding your position took too long. Try again.',
    loc_unsupported: 'This phone cannot give a location to this page.',
    loc_weak: 'Precise location is off or only approximate. Turn on precise location and try again.',

    // Maintenance: the sensor's own clock, compared with this phone
    clkTitle: 'Sensor clock',
    clkReading: 'Reading the sensor clock…',
    clkSet: 'Set',
    clkNotSet: 'Not set',
    clkSrc: 'Source: {s}.',
    clkSrc_rtc: 'the sensor’s own clock chip',
    clkSrc_phone: 'set from a phone',
    clkSrc_other: 'another source',
    clkSrc_none: 'none',
    clkSrc_none_rtc: 'none (a clock chip is fitted but holds no time)',
    clkSame: 'The same time as this phone.',
    clkAhead: 'About {d} ahead of this phone.',
    clkBehind: 'About {d} behind this phone.',
    clkNoneNote: 'Fill reports made now carry no sensor time.',
    clkHint: 'Every fill report carries the sensor’s own time next to this phone’s time, so IT can see that the two agree. The sensor’s time can only be changed here, with maintenance approval.',
    clkBtn: 'Set from this phone',
    clkQ: 'Set the sensor clock to this phone’s time? This counts as a settings change.',
    clkYes: 'Set the clock',
    clkDone: 'The sensor clock was set from this phone.',
    clkBad: 'The sensor did not accept this phone’s time. Check the date and time on this phone.',
    clkFail: 'The clock was not set: {e}',
    clkReadFail: 'Could not read the sensor clock: {e}',

    // Maintenance: fuel level calibration (firmware 4.0.1 and later, calibration approval): the installer's dipstick reading
    lvTitle: 'Fuel level calibration',
    lvNotCal: 'Not calibrated',
    lvCal: 'Calibrated. Level now: {v} mm',
    lvCalNoRead: 'Calibrated. No reading now.',
    lvReading: 'Reading the fuel level state…',
    lvHint: 'Measure the fuel level with a dipstick while the fuel is steady: no filling or draining, and the generator off. Take three readings and enter their average here. Keep the fuel steady until the sensor answers. The sensor shows this level from then on.',
    lvLabel: 'Fuel level measured with the dipstick (mm)',
    lvBtn: 'Calibrate',
    lvInstHint: 'The sensor is calibrated with one can of fuel: the can is taken out of the tank and poured back. About 30 minutes. The generator stays off.',
    lvInstNot: 'Installed with little fuel. The sensor finishes by itself at the next filling.',
    lvInstBtn: 'Start the installation',
    lvIn_empty: 'enter the dipstick reading in mm',
    lvIn_num: 'enter a number',
    lvIn_range: 'enter 0 to 400 mm',
    lvConfirmSet: 'Set the fuel level to {v} mm?',
    lvConfirmDiff: 'The sensor now reads {c} mm: this changes it by {d} mm.',
    lvConfirmSame: 'The sensor now reads {c} mm: this does not change it.',
    lvYes: 'Confirm',
    lvDone: 'Fuel level calibrated: {v} mm',
    lve_no_reading: 'The sensor has no steady reading yet. Wait a few seconds and try again.',
    lve_moving: 'The fuel level is changing. Wait until filling or draining has stopped, then try again.',
    lve_height: 'Mounting height out of range. Check the dipstick value and how the sensor is mounted.',
    lve_store: 'The sensor could not save this. Try again.',
    lve_bad_input: 'The fuel level must be between 0 and 400 mm.',
    // firmware 4.0.9 and later (fuel level method 8.0): the sensor sends its own sentence with the numbers; these stand in when it sends none
    lve_interrupted: 'The measurement was interrupted: the sensor needs 10 seconds of radar readings without a break. Keep the sensor powered, wait 10 seconds, then try again.',
    lve_no_radar_calibration: 'The radar gave no calibration data to store. Switch the sensor off and on and try again. If it happens again, the sensor is faulty.',
    lve_too_little_fuel: 'Too little fuel for the calibration. Add fuel and try again.',
    lve_echoes_not_found: 'The sensor does not see the fuel surface and the tank floor clearly. Check that the sensor sits straight on the tank and nothing stands below it, then try again.',
    lve_too_much_fuel: 'Too much fuel: the fuel surface is too close to the sensor. Try again when the level is lower.',
    lve_fuel_moving: 'The fuel is not standing still. Stop filling or draining, wait until the fuel is calm, then try again.',
    lve_dipstick_mismatch: 'The level the sensor sees does not fit the number entered. Read the dipstick again, check the number, then try again.',

    // Maintenance: resistive output calibration (a proof-of-concept page; production does it once over the USB-UART tool)
    emuTitle: 'Resistive Sensor Emulation',
    emuElectronic: '10-200 ohm (Electronic Sensor)',
    emuSam1: '10-180 ohm (SAM1 Sensor)',
    emuSaved: 'Saved. The output follows this sensor now.',
    emuFail: 'Not saved: {e}',
    // Maintenance: RS-485 (Modbus) settings (firmware 4.0.3, hello.caps `modbus`; the sensor answers a Modbus master such as an SMPS or DG controller)
    mbTitle: 'RS-485 (Modbus)',
    mbId: 'Slave ID (1 to 247)',
    mbBaud: 'Baud rate',
    mbParity: 'Parity',
    mbParity_none: 'None',
    mbParity_even: 'Even',
    mbParity_odd: 'Odd',
    mbStop: 'Stop bits',
    mbDataLabel: 'Data bits (fixed)',
    mbData: '8',
    mbDefault: 'Use defaults (ID 2, 9600, no parity, 1 stop bit)',
    mbIdErr_empty: 'enter a slave ID, 1 to 247',
    mbIdErr_num: 'enter a whole number',
    mbIdErr_range: 'enter 1 to 247',
    mbState_silent: 'Not answering on the bus yet (level not calibrated, or the sensor has just started)',
    mbState_no_level: 'Answering: no valid level right now (register 40001 = 65535)',
    mbState_level: 'Answering with the fuel level',
    mbStateUnknown: 'Bus state not known',
    mbSaved: 'Saved. The sensor now uses slave ID {id}, {baud} baud, {parity}, {stop}, 8 data bits.',
    mbParityText_none: 'no parity',
    mbParityText_even: 'even parity',
    mbParityText_odd: 'odd parity',
    mbStop1: '1 stop bit',
    mbStop2: '2 stop bits',
    mbFail: 'Not saved: {e}',
    mbHint1: 'The master (the SMPS or DG controller) must use the same slave ID, baud rate, parity and stop bits as set here. The new settings work from the next request on the bus.',
    mbHint2: 'Register 40001 = round(4095 × fuel % ÷ 100). It is the same value as the resistive output and the Raw ADC Value on the main screen. To check the connection, compare the value the SMPS or DG controller shows with the Raw ADC Value in this app.',
    mbHint3: '65535 means there is no valid level.',
    // Maintenance: temperature calibration (firmware 4.0.4, hello.caps `tempcal`, settings approval): a one-time step at the factory
    tcTitle: 'Temperature calibration (factory)',
    tcNow: 'Sensor temperature now: {v} °C ({s})',
    tcNowNone: 'Sensor temperature now: no reading',
    tcSrc_accel: 'accelerometer',
    tcSrc_esp32: 'ESP32 (backup)',
    tcColSource: 'Source',
    tcColReading: 'Reading',
    tcColOffset: 'Offset',
    tcRowAccel: 'Accelerometer',
    tcRowEsp32: 'ESP32',
    tcDash: '–',
    tcCal: 'Calibrated at {v} °C',
    tcCalNoRoom: 'Calibrated',
    tcNotCal: 'Not calibrated',
    tcNotCalAgain: 'Not calibrated. Calibrate again.',
    tcSettling: 'Accelerometer: settling (about 1 minute). Calibrate after that.',
    tcOutOfRange_accel: 'Accelerometer: reading outside its working range, not used.',
    tcOutOfRange_esp32: 'ESP32: reading outside its working range, not used.',
    tcLabel: 'Room temperature now (°C)',
    tcIn_empty: 'enter the room temperature in °C',
    tcIn_num: 'enter a number',
    tcIn_dec: 'enter at most 2 decimals',
    tcIn_range: 'enter 0 to 50 °C',
    tcRead: 'Read again',
    tcReading: 'Reading…',
    tcBtn: 'Calibrate',
    tcConfirmQ: 'Calibrate with a room temperature of {v} °C? It replaces the stored offsets of the parts the sensor can read now.',
    tcYes: 'Confirm',
    tcDone: 'Calibrated at {v} °C. Stored offsets: accelerometer {a}, ESP32 {e}.',
    tcOffNone: 'none',
    tcFail: 'Not calibrated: {e}',
    tcReadFail: 'Could not read the temperature: {e}',
    tcHint1: 'A one-time step at the factory. Reset to defaults does not undo it.',
    tcHint2: 'Power the sensor for at least 20 minutes first (the board warms up). Put a reference thermometer next to the sensor, away from sun, fans and AC air, and enter its reading to 0.1 °C.',
    tcHint3: 'The Sensor temperature in this app and Modbus register 40002 then show the calibrated value.',
    resTitle: 'Resistive output calibration',
    resCalibrated: 'Calibrated',
    resNotCal: 'Not calibrated',
    resOpen: 'Calibrate',
    resClear: 'Clear calibration',
    resClearQ: 'Clear the saved calibration? The nominal values are used again.',
    resClearYes: 'Clear',
    resCleared: 'Calibration cleared.',
    resStep: 'Step {i} of {t}',
    resBranch: 'Branch {n}',
    resProbeStep: 'Meter probes touching',
    resProbeHint: 'Touch the two probes together and type what the meter shows.',
    resNom: 'Nominal {v}',
    resExpect: 'Expect about {v}',
    resProbe: 'Probes {v}',
    resProbeErr: 'Probes: 0 to {max} Ω.',
    resLabel: 'Measured (Ω)',
    resBack: 'Back',
    resNext: 'Next',
    resSave: 'Save',
    resDone: 'Done',
    resSaved: 'Saved. The output uses the new values.',
    resTestOpen: 'Test the output',
    resTestStep: 'Test {i} of {t}',
    resTestCalc: 'The sensor calculates {v}',
    resTestHead: 'Wanted · Calculated · Output · Difference',
    resTestRow: '{w} · {c} · {o} · {d}',
    resTestWorst: 'Largest difference {v}',
    resTestDone: 'Test done. The output is back to the fuel level.',
    resStarting: 'Switching the outputs off…',
    resErr_empty: 'Enter the reading.',
    resErr_nan: 'Enter a number.',
    resErr_range: 'Expected {lo} to {hi} Ω.',
    resFail: 'Not done: {e}',

    fwTitle: 'Firmware update',
    fwNow: 'Installed: {v} ({b})',
    fwChoose: 'Choose update file (.fwpkg)',
    fwOpen: 'Update firmware',
    fw_file: 'File',
    fw_ver: 'Version',
    fw_verVs: '{v} (installed {i})',
    fw_chip: 'Chip',
    fw_var: 'Variant',
    fw_built: 'Built',
    fw_e_notpkg: 'This is not a firmware file for this sensor.',
    fw_e_size: 'The file is incomplete or damaged. Get it again.',
    fw_e_chip: 'This file is for {p}. This sensor is {d}.',
    fw_e_big: 'This file is too large for this sensor.',
    fw_e_variant: 'This file is not a known firmware variant.',
    fw_e_older: 'This is older than the installed version {v}. Your approval does not allow going back.',
    fw_w_same: 'This is the version already installed.',
    fw_w_variant: 'This is a {p} build. The sensor now runs a {d} build.',
    fw_w_gen_to: 'After this update the sensor shows NO fuel level and the generator does NOT run until the installation with one can of fuel is finished: 20 to 40 minutes at the tank. Update only when you stand at the tank with an empty can with marks at 5, 10 and 20 litres, a hose pump, a dipstick and at least 40 mm of fuel, and hold an approval for the calibration. · अपडेट के बाद इंस्टॉलेशन पूरा होने तक जनरेटर नहीं चलेगा।',
    fw_w_gen_back: 'After this update the sensor shows NO fuel level and the generator does NOT run until the fuel level is calibrated again.',
    fw_w_demo: 'Demo mode: this is not a real firmware package. The simulated sensor accepts any file.',
    fw_w_older: 'This is older than the installed version {v}. Your approval allows going back.',
    fwInstall: 'Install {v}',
    fwSummary: '{chip} - {variant} - version {v}',
    fwInstallAny: 'Install this file',
    fwFailed: 'The update did not finish',
    fwKeep: 'Keep this screen on and stay close to the sensor until the update has finished.',
    fwRadio: 'Preparing the radio…',
    fwBegin: 'Starting the update…',
    fwSending: 'Sending… {p} %',
    fwBytes: '{a} of {b}',
    fwSpeedLbl: 'Speed {v}',
    fwEta: 'about {t} left',
    fwEtaCalc: 'working out the time left…',
    fwEtaDone: 'almost done',
    fwChecking: 'Checking the file on the sensor…',
    fwCancel: 'Cancel update',
    fwCancelled: 'Update cancelled. The sensor kept its current firmware.',
    fwAccepted: 'The sensor accepted the update and is restarting.',
    fwDrop: 'The Bluetooth connection dropped before the update finished. The sensor keeps its current firmware. Move closer, reconnect and try again.',
    fwStalled: 'The sensor stopped answering during the update. The sensor keeps its current firmware. Move closer and try again.',
    fwRefused: 'The sensor refused the file: {e}.',
    fwBusy: 'The sensor is busy. Try again in a moment.',
    fwLost: 'The sensor stopped the update. The sensor keeps its current firmware. Start the update again.',
    ota_format: 'not a firmware file',
    ota_chip: 'wrong chip',
    ota_variant: 'wrong variant',
    ota_older: 'older version',
    ota_big: 'too large',
    ota_signature: 'signature not valid',
    ota_image: 'damaged image',
    ota_hash: 'file damaged in transfer',
    ota_write: 'flash write failed',
    ota_busy: 'sensor busy',
    ota_grant: 'your approval does not allow a firmware update',
    ota_no_session: 'approval has ended',
    ota_link_mode: 'the radio is in long-range mode',
    crashTitle: 'Crash report',
    crashText: 'A crash report is stored on the sensor. Download it and send it to MRM support.',
    crashDl: 'Download crash report',
    crashReading: 'Reading the crash report… {p} %',
    crashGot: 'Downloaded.',
    crashErase: 'Erase crash report',
    crashEraseQ: 'Erase the crash report from the sensor?',
    crashEraseYes: 'Erase',
    crashNone: 'There is no crash report on the sensor.',

    // Fill reports
    frTitle: 'Fill report',
    frIdleHint: 'Before you pour, press Start filling. When you have finished, press End filling and enter the litres you filled.',
    frStart: 'Start filling',
    frFilling: 'Filling since {t}',
    frFillHint: 'Press End filling when you have stopped pouring.',
    frEnd: 'End filling',
    frMeas: 'Preparing… {t}/{m}',
    frLitres: 'Litres you filled',
    frBlind: 'Enter the litres from the pump meter or the cans, not from this screen.',
    frConfirm: 'Confirm and sign',
    frBadL: 'Enter the litres you filled, for example 50 or 50.5.',
    frRestarted: 'The sensor restarted during this fill. The report says so.',
    frDoneMsg: 'Fill report #{n} is signed. Copy it or send it on WhatsApp.',
    frDoneMsgOp: 'Fill report #{n} is signed.',   // operator view: the Last fill report card is hidden; Download fuel fill report follows right under it
    frLast: 'Last fill report',
    frFigs: 'Operator {o}',
    frNotCal: 'The fuel level is not calibrated. A fill can be recorded after the fuel level calibration.',
    frNotEntered: 'not entered',
    frFlags: 'Check: {f}',
    frCopy: 'Copy',
    frWa: 'Send on WhatsApp',
    frFileShared: 'File shared.',                          // (Maintenance: Share all fill reports)
    frFileSaved: 'File saved to the Downloads folder.',
    // Download fuel fill report (ui/fillfile.js): the newest signed fill report in one encrypted file; its ready state and messages are the df* ones
    ffSave: 'Download fuel fill report',
    ffSaveLast: 'Download last fuel fill report',            // the sensor's newest report was not made in this session (an earlier fill, or another phone)
    ffHintLast: 'Puts the last fill report of this sensor (#{n}) into one file.',

    // Download sensor data (DATAFILE.md): everything the sensor gives, in one encrypted file that the operator shares (or saves to Downloads)
    dfSave: 'Download sensor data',
    dfHint: 'Reads all the data of this sensor into one file.',
    dfStep: 'Reading the sensor: {what} ({n} of {m})',
    dfFieldLog: 'Reading the field log: {p} %',
    dfPacking: 'Packing and encrypting the file…',
    dfNear: 'Stay close to the sensor and keep this screen on. This can take up to 3 to 4 minutes.',
    dfWhat_hello: 'sensor details',
    dfWhat_status: 'status',
    dfWhat_regs: 'readings',
    dfWhat_clock: 'clock',
    dfWhat_link: 'Bluetooth link',
    dfWhat_fillstate: 'fill report state',
    dfWhat_filllog: 'fill reports',
    dfWhat_fieldlog: 'field log',
    dfWhat_devicelog: 'device log',
    dfReady: 'The file {name} is ready.',
    dfReadyError: 'The file {name} is ready. 1 item could not be read from the sensor and is left out.',
    dfReadyErrors: 'The file {name} is ready. {n} items could not be read from the sensor and are left out.',
    dfShare: 'Share now',
    dfToDownloads: 'Save to Downloads instead',
    dfAgain: 'Read the sensor again',
    dfShared: 'The file was shared.',
    dfShareFail: 'The file could not be shared ({e}). You can save it to Downloads instead.',
    dfTooBig: 'The file ({mb} MB) is too big for the Share button. It is saved as {name} in your Downloads folder: send it from there.',
    dfTooBigError: 'The file ({mb} MB) is too big for the Share button. It is saved as {name} in your Downloads folder: send it from there. 1 item could not be read from the sensor and is left out.',
    dfTooBigErrors: 'The file ({mb} MB) is too big for the Share button. It is saved as {name} in your Downloads folder: send it from there. {n} items could not be read from the sensor and are left out.',
    dfDone: 'Saved {name} in your Downloads folder.',
    dfDoneError: 'Saved {name} in your Downloads folder. 1 item could not be read from the sensor and is left out.',
    dfDoneErrors: 'Saved {name} in your Downloads folder. {n} items could not be read from the sensor and are left out.',
    dfCancelling: 'Cancelling…',
    dfCancelled: 'Cancelled. Nothing was saved.',
    dfFail: 'The file could not be saved: {e}',
    dfNoLink: 'The sensor is not connected. Connect and try again.',
    frTimeNA: 'time unknown',
    frLocating: 'Getting your location…',
    frLocHint: 'The report records where you pressed Start.',
    frSkipLoc: 'Continue without location',
    frTryAgain: 'Try again',
    frNoLoc: '{why} You can continue without it. The report then will not include your position.',
    frLocNone: 'No position saved.',
    frMoved: 'You are {m} m from where you pressed Start. The report will say that you moved more than 100 m.',
    frf_0: 'sensor restarted',
    frf_1: 'level had not settled',
    frf_3: 'tank size changed',
    frf_4: 'level not confirmed',
    frf_5: 'a fuel event is unverified',
    frf_6: 'closed automatically',
    frf_7: 'moved more than 100 m from the start position',
    frf_8: 'fuel was already flowing when Start was pressed, so the sensor litres may include some of it',
    frf_9: 'the fuel was below the measurable level at Start or during the fill',   // fw 4.0.11
    fre_busy: 'A fill report is already open.',
    fre_rate_limited: 'Too many fill reports. Wait 10 minutes.',
    fre_measuring: 'Still measuring. Wait until the level has settled.',
    fre_not_open: 'There is no open fill report. Press Start filling first.',
    fre_not_ready: 'The level has not settled yet. Wait a little.',
    fre_off: 'Fill reports are not available on this sensor.',
    fre_not_calibrated: 'The fuel level is not calibrated. A fill can be recorded after the fuel level calibration.',
    fre_sign_error: 'The sensor could not sign the report. Try again.',
    fre_store_error: 'The sensor could not save the report. Try again.',
    fre_bad_input: 'The sensor did not accept the litres. Check the number.',
    fillsTitle: 'Fill reports',
    fillsHint: 'Newest first. The code is the signed report: IT checks it with the MRM authority tool.',
    fillsNone: 'No fill reports yet.',
    fillsLoading: 'Loading fill reports…',
    fillsSum: 'Operator {o} · sensor {s} · drained {d}',
    fillsCopy: 'Copy report',
    fillsShareAll: 'Share all reports as a file ({n})',
    fillsMore: 'Showing the newest {n} of {c}.',
    totFilled: 'Filled since installation',
    totDrained: 'Drained since installation',
    totFills: '{n} fills',
    totFill1: '1 fill',
    totDrains: '{n} removals',
    totDrain1: '1 removal',
    totFilling: 'Filling now: +{v} L so far',
    totDraining: 'Fuel going out now: {v} L so far',
    totSlow: 'Slow fuel use being counted (engine running, or a leak)',
    // fw 4.0.11 (status.fuel.below / below_n / below_last): the fuel was below the measurable level; what moved there is not in the totals (fw 5.0.3: it is, less exactly)
    totBelowN: 'Below the measurable level: {n} times{last}. What moved there may be missing from these totals.',
    totBelow1: 'Below the measurable level: 1 time{last}. What moved there may be missing from these totals.',
    totBelowLast: ' (last {t})',
    totBelowNow: 'The fuel is below the measurable level now: what moves there may be missing from the totals.',

    rstTitle: 'Reset to defaults',
    rstText: 'For a new installation: sets the tank size and capacity, the sensor type, the RS-485 (Modbus) settings, the fuel totals, the remembered level and the site ID and location back to the start.',
    rstKeep: 'Kept: the firmware, the sensor’s keys and identity, its event log, the fill-report numbering, and the resistive output calibration and the temperature calibration made at the factory.',
    // The same texts for a sensor without the newer features (firmware 4.0.1 / 4.0.2: no RS-485 (Modbus) settings, no temperature calibration); see resetTexts()
    rstTextBase: 'For a new installation: sets the tank size and capacity, the sensor type, the fuel totals, the remembered level and the site ID and location back to the start.',
    rstKeepBase: 'Kept: the firmware, the sensor’s keys and identity, its event log, the fill-report numbering and the resistive output calibration made at the factory.',
    w_resetSubBase: 'The tank size and capacity, the fuel totals, the site ID, the site location and the sensor type are back at the start. The level settles within about 2 min.',
    rstBtn: 'Reset to defaults',
    rstQ: 'This clears, and cannot be undone:',
    rstL1: 'the tank size and capacity (back to the calibrated Eicher tank)',
    rstL2: 'the fuel totals: filled and drained go back to 0 (the old totals stay in the event log)',
    rstL3: 'the remembered fuel level',
    rstL3Can: 'the installation with the can of fuel (the fuel level calibration)',
    rstL4: 'the list of fill reports on the sensor and their count since the reset (report numbers keep counting up)',
    rstL5: 'the site ID and the site location',
    rstL6: 'the sensor type (back to 10-200 ohm, Electronic Sensor)',
    rstL7: 'the RS-485 (Modbus) settings (back to slave ID 2, 9600 baud, no parity, 1 stop bit: set them again if the controller uses others)',
    rstType: 'Type RESET to confirm',
    rstTypeLbl: 'Confirmation',
    rstAfter: 'The sensor restarts about 2 s after “Reset now”. The next start-up measures the level from scratch and takes up to about 2 min to settle.',
    rstAfterCan: 'The sensor restarts about 2 s after “Reset now”. Then it shows NO fuel level and the generator does NOT run until the installation with one can of fuel is done again.',
    rstYes: 'Reset now',
    rstFail: 'Not reset: {e}',
    w_resetting: 'Resetting to defaults…',
    w_resetDone: 'Reset to defaults done',
    w_resetSub: 'The tank size and capacity, the fuel totals, the site ID, the site location, the sensor type and the RS-485 (Modbus) settings are back at the start. The level settles within about 2 min.',
    w_resetSubCan: 'The tank size and capacity, the fuel totals, the site ID, the site location, the sensor type and the RS-485 (Modbus) settings are back at the start. There is no fuel level and the generator does not run until the installation is done again (Maintenance, Fuel level calibration).',
    w_updInstall: 'The sensor shows no fuel level now and the generator does not run. Do the installation: Maintenance, Fuel level calibration.',
    rsTitle: 'Restart sensor',
    rsText: 'The level is saved first. The sensor is back in about 30 s.',
    rsBtn: 'Restart sensor',
    rsQ: 'Restart the sensor now? Maintenance ends.',
    rsYes: 'Restart now',
    w_restarting: 'Restarting…',
    w_reconnect: 'The app reconnects by itself in about 30 s.',
    w_hint: 'Stay close to the sensor with the sensor powered on. This page updates by itself.',
    w_long: 'Still waiting for the sensor. Stay close to it and check that Bluetooth is on.',
    w_restarted: 'The sensor restarted.',
    w_trial: 'Now running {v}. Checking itself…',
    w_trialSub: 'This takes up to 2 minutes. Stay close to the sensor.',
    w_updated: 'Update complete. Now running {v}.',
    w_rolledBack: 'The update did not work. The sensor went back to {v}.',
    w_rolledSub: 'The sensor keeps working on the old version. Tell MRM support.',
    w_trialSlow: 'Now running {v}. Its self-check has not finished yet.',
    w_ended: 'Maintenance has ended. Get approval again for more changes.',
    w_giveup: 'The sensor did not come back yet. Press Connect to reconnect.',
    backHome: 'Back to fuel level',

    // RS-485 registers and the radio mode
    rgTitle: 'RS-485 registers',
    rgBtn: 'More details',
    rgIntro: 'The values the sensor sends to the RS-485 (Modbus) receiver, as that receiver sees them.',
    rgReg: 'Register',
    rgName: 'Item',
    rgRaw: 'Raw (hex)',
    rgValue: 'Value',
    rgReceiver: 'receiver only',
    rgReceiverHint: 'Filled in by the receiver, not by the sensor.',
    rgLive: 'Live · block {s}',
    rgStale: 'No new data for {t}',
    rgWaiting: 'Waiting for data…',
    rgInvalid: 'invalid',
    rgNotSet: 'not set',
    rgNever: 'never',
    rgNone: 'none',
    rgUnknownItem: 'Register {r}',
    rgUnknownValue: 'unknown',
    lrTitle: 'Long-range mode',
    lrToggleOn: 'Long-range mode is on',
    lrToggleOff: 'Long-range mode is off',
    lrTurnOn: 'Turn on long-range mode',
    lrTurnOff: 'Turn off long-range mode',
    lrHelp: 'Long-range mode lets this phone read the registers from much farther away, but slowly. Connect close to the sensor first, turn it on, then walk away. If the connection drops, come back close and connect again.',
    lrSwitching: 'Switching…',
    lrPhy: 'Radio: {p}',
    lrRssi: 'Signal: {s} dBm',
    lrRssiNone: 'Signal: not measured',
    lrNoSupport: 'This phone did not switch to long range, so the radio stays on {p}. Not every phone supports it.',
    lrOkCoded: 'Long range is active.',
    lrFail: 'Could not change the radio mode: {e}',
    lrSlow: 'In long-range mode only status and registers are available. Turn it off before a firmware update.',

    // Debug logs
    lgTitle: 'Device log',
    lgBtn: 'Device log',
    lgIntro: 'Debug build only. Newest lines at the bottom.',
    lgDebugLines: 'Include debug lines',
    lgPause: 'Pause',
    lgResume: 'Resume',
    lgClear: 'Clear',
    lgCopy: 'Copy log',
    lgEmpty: 'No log lines yet.',
    lgLost: '{n} older lines were lost.',
    lgLoading: 'Loading…',
    lgPaused: 'Paused',
    lgCopyMsg: 'Log copied.',

    // Sensor visualization (debug builds): the live radar echo, amplitude against distance
    vizBtn: 'Recording',
    vizTitle: 'Recording',
    vizIntro: 'Debug build only. Above: the live radar echo, how strong the reflection is (amplitude) at each distance from the sensor chip, about 10 frames a second. Below: record all of it to a file you can share.',
    vizSettings: 'Plot settings',
    vizBack: 'Back to the dashboard',
    vizChartLabel: 'Live radar echo: amplitude against distance from the sensor chip',
    vizAxisX: 'Distance from the sensor chip (mm)',
    vizAxisY: 'Amplitude',
    vizStarting: 'Starting the radar stream…',
    vizWaiting: 'Waiting for the first frame…',
    vizPause: 'Pause',
    vizResume: 'Resume',
    vizPeakHold: 'Peak hold',
    vizPeakReset: 'Reset peak',
    vizRangeLabel: 'Distance range',
    vizRangeFull: 'Full range',
    vizRange0100: '0 to 100 mm',
    vizRange0200: '0 to 200 mm',
    vizRange100300: '100 to 300 mm',
    vizScaleLabel: 'Amplitude scale',
    vizScaleAuto: 'Automatic',
    vizStat: 'Frame {seq} · {fps} frames/s · {temp} °C',
    vizStatLost: ' · {n} frames lost',
    vizPeak: 'Strongest echo in view: {a} at {d} mm',
    vizCursor: '{d} mm · amplitude {a}',
    vizEstimate: 'Level estimate: {h} mm ({state})',
    vizEstimateNone: 'Level estimate: none yet',
    vizFlagSat: 'Saturated: the echo is too strong for the receiver',
    vizFlagDelay: 'Frame delayed',
    vizFlagCal: 'The radar needs a calibration',
    vizFlagLost: 'Frames lost before this one',
    vizLinkMode: 'The stream does not work while long-range mode is on.',
    vizSwitchFast: 'Turn off long-range mode and start',
    vizErr: 'Could not start the stream: {e}',
    vizLost: 'The stream stopped.',

    // Recording (debug builds): data kept on the phone, shared as text files
    lvLevel: 'Level (mm)',
    lvLitres: 'Litres',
    lvPct: 'Fill',
    lvStatus: 'Status',
    lvEst: 'Estimate',
    lvShown: 'Shown (mm)',
    lvTemp: 'Temp',
    lvLink: 'Link',
    recKeep: 'You can leave this page, for example to see the dashboard: the recording keeps running, a green bar at the top shows it, and the Recording button brings you back.',
    recBtnActive: 'Recording {t} (tap to open)',
    recDiscAgain: 'A recording is running. Tap again to disconnect and stop it.',
    recLogData: 'Level {mm} mm · {l} L · {pct} % · {state}',
    recLogCap: 'Capacitive {mm} mm',
    recLogCapNone: 'Capacitive: no reading',
    recCapHint: 'Also record the capacitive sensor (Escort TD-150-BLE): the app connects to it and reads its level every 3 s. Works in Chrome and Edge without any setting. Disconnect the Escort phone app first: the sensor takes one connection at a time.',
    recCapBtn: 'Also record the capacitive sensor',
    recCapStop: 'Stop capacitive logging',
    recCapAll: 'Show all Bluetooth devices (if the sensor is not listed)',
    recCapInfo: '{name} · {n} readings · last {ago} s ago',
    recCapBytes: 'Latest reply: {hex}',
    recCapWait: 'Waiting for the first reading…',
    recCapErr_unsupported: 'This browser has no Bluetooth.',
    recCapGuideHead: 'Switch on one browser setting (once on this {browser}), then come back:',
    recCapG1: 'Tap Copy, open a new tab, paste this into the address bar and press Enter (a web page cannot open it for you):',
    recCapCopy: 'Copy',
    recCapG2: 'Next to "Experimental Web Platform features" choose Enabled.',
    recCapG3: 'Tap Relaunch at the bottom. The browser restarts and opens its tabs again.',
    recCapG4: 'Connect to the sensor again, open Recording and tap "Also record the capacitive sensor". Choose the TW_… or TD_… device in the list.',
    recCapG5: 'Do this before starting a recording: the restart interrupts a running recording (it can then be continued from Saved recordings). After the tests the setting can be put back to Default.',
    recCapNoChrome: 'This browser cannot connect to Bluetooth devices. Use Chrome (on an Android phone or a computer) or Edge (on a computer).',
    recCapNoIos: 'An iPhone or iPad cannot connect to Bluetooth devices from a web page. Use an Android phone with Chrome, or a computer with Chrome or Edge.',
    recCapEscortGa: '{mm} mm (level {level} of 4095) · {temp} °C',
    recCapEscort: '{mm} mm (level {level} of 4095) · {temp} °C · CNT {cnt}',
    recCapEscortNoLevel: 'no level (the sensor sent {level}) · {temp} °C',
    recCapErr_cancelled: 'No device was chosen.',
    recCapErr_other: 'Could not connect to that device: {e}. If the Escort phone app is connected to it, disconnect the app (or switch the phone\'s Bluetooth off) and try again.',
    recTitle: 'Record sensor data',
    recIntro: 'Keeps the radar echoes, the level estimates with their confidence, the algorithm internals, the device log and your readings in a file you can share. Keep this page open, the screen on and the phone charging. If the sensor is switched off and on the recording carries on by itself.',
    recNotesPh: 'Notes: tank, mount, lens, what you will do',
    recModeLabel: 'Waveforms to keep',
    recMode_adaptive: 'Smart, best for hours: every frame when the sensor is unsure, the level moves or you add a reading; else one a second (about 8 MB an hour when quiet)',
    recMode_all: 'Every frame (recommended): 10 a second, about 40 MB an hour',
    recMode_slow: 'One frame a second: about 8 MB an hour',
    recStart: 'Start recording',
    recStartNoNotes: 'Start without notes',
    recNoNotes: 'No notes typed. Write the tank, the mount and what you will do: later nobody can tell what this recording was. To record without notes, tap the button again.',
    recStop: 'Stop recording',
    recStopAgain: 'Tap again to stop',
    recStarting: 'Starting…',
    recInfo: '● Recording {t} · {frames} frames kept · {mb} MB',
    recInfoLost: ' · {n} frames missed',
    recInfoHot: ' · every frame now',
    recInfoMemory: ' · NOT SAVED ON THE PHONE',
    recWaiting: 'Link lost: reconnecting by itself. The recording carries on when the sensor is back. If it does not, tap Reconnect above.',
    recNoteTitle: 'Add a note',
    recNotePh: 'What happened: engine started, pump on, 20 L added',
    recNoteAdd: 'Add note',
    recNoteEmpty: 'Type the note first.',
    recNoteAdded: 'Note added to the recording.',
    recAddTitle: 'Add a reading',
    recRemind: 'The level changed by {mm} mm since your last reading. Add what you measured now: litres added, dipstick, DG controller.',
    recRemindStart: 'The level changed by {mm} mm since the start and no reading was added. Add what you measured now: litres added, dipstick, DG controller.',
    recStopNoRefs: 'No reading was added to this recording. Without the litres added, a dipstick level or the DG controller reading nobody can check the sensor later. Add them now if you have them, then tap Stop again.',
    recStopMoved: 'The level changed by {mm} mm since your last reading. Add the last readings if you have them, then tap Stop again.',
    recRefPoured: 'Litres added (minus: taken out)',
    recRefDipstick: 'Dipstick level (mm)',
    recRefDgPct: 'DG controller shows (%)',
    recRefDgLitres: 'DG controller shows (litres)',
    recRefOhm: 'Meter on the sensor output (ohm)',
    recRefNote: 'Note',
    recValuePh: 'Value',
    recTextPh: 'Comment',
    recAdd: 'Add',
    recAdded: 'Added to the recording.',
    recErr_empty: 'Type a value.',
    recErr_number: 'That is not a number.',
    recErr_range: 'That value is out of range.',
    recErr_kind: 'Choose what the reading is.',
    recErr_idle: 'Start the recording first.',
    recLogTitle: 'Recording log',
    recLogEmpty: 'Nothing yet. Start the recording.',
    recLogStarted: 'Recording started',
    recLogRef: '{kind}: {value}{text}',
    recLogLinkLost: 'Link lost',
    recLogResumed: 'Link back',
    recLogRestarted: 'The sensor was restarted',
    recLogState: 'Sensor state: {from} to {to}',
    recLogFull: 'Keeping every frame: {why}',
    recLogStopped: 'Recording stopped ({why})',
    recLogAppResumed: 'Recording continued after the page was opened again',
    recLogRetry: 'The sensor is not ready, trying again',
    recLogEv_cap_on: 'Capacitive sensor: recording {name}',
    recLogEv_cap_off: 'Capacitive sensor: NOT recorded. To add it, tap "Also record the capacitive sensor" at the top of this card.',
    recLogEv_cap_start: 'Capacitive sensor: connected to {name}',
    recLogEv_cap_stop: 'Capacitive sensor: stopped after {n} readings',
    recLogEv_cap_restart: 'Capacitive sensor: no reading for {s} s, connection renewed',
    recLogEv_cap_failed: 'Capacitive sensor: could not connect ({why})',
    recCapWhy_unsupported: 'this browser does not allow it, see the message at the button',
    recCapWhy_cancelled: 'no device was chosen',
    recLogMemoryStore: 'This browser cannot keep files for the app: the recording is lost if the page is closed or reloaded. Share it before that.',
    recWhy_start: 'the recording just started',
    recWhy_unsure: 'the sensor is unsure',
    recWhy_motion: 'the level is moving',
    recWhy_flag: 'a frame was flagged',
    recWhy_ref: 'you added a reading',
    recWhy_resume: 'the link came back',
    recWhy_restart: 'the sensor restarted',
    recStop_user: 'you stopped it',
    recStop_other_sensor: 'another sensor connected',
    recStop_storage_error: 'the phone could not store more',
    recStop_size_limit: 'the size limit was reached',
    recStop_resume_failed: 'it could not go on',
    recStop_user_disconnect: 'you disconnected',
    recStartErr: 'Could not start: {e}',
    recStartErr_link_mode: 'The stream does not work while long-range mode is on. Turn it off first (More details, long-range off).',
    recStartErr_other_sensor: 'This recording belongs to another sensor.',
    recStartErr_other_tab: 'Another tab of this app is recording it now.',
    recStartErr_not_connected: 'Connect to the sensor first.',
    recStartErr_storage: 'The phone could not store the recording: {e}',
    recListTitle: 'Saved recordings',
    recListEmpty: 'No recordings saved on this phone yet.',
    recRow: '{mac} · {date} · {dur} · {mb} MB · {files}',
    recFiles1: '1 file',
    recFilesN: '{n} files',
    recState_done: 'finished',
    recState_interrupted: 'interrupted, data kept',
    recState_recording: 'recording now',
    recState_elsewhere: 'recording now in another tab: stop it there, then save or delete it',
    recShare: 'Share',
    recShareAll: 'Share all recordings',
    recDownload: 'Download',
    recDelete: 'Delete',
    recDeleteAgain: 'Tap again to delete',
    recContinue: 'Continue this recording',
    recPartsSummary: 'Files of this recording',
    recPartRow: '{name} · {mb} MB',
    recShared: 'Shared.',
    recDownloaded: 'Saved to the Downloads folder.',
    recDownloadedZip: 'Saved to the Downloads folder as one zip with {n} files.',
    recPreparing: 'Preparing the files. Please wait.',
    recInOtherTab: 'Another tab of this app is recording it now. Stop it there first.',
    recNotHere: 'Nothing was saved: this recording was deleted, or another tab of this app is recording it now (stop it there first).',
    recLeftOut: 'The recording that is running in another tab is not included.',
    recShareFail: 'Could not prepare the files: {e}',
    recStorage: 'This phone: {used} MB used by the browser, about {free} MB free.',
    recKeepOn: 'Screen is kept on while recording.',
    recBarText: '● Recording {t}',
    recBarRemind: '● Recording {t} · add a reading',
    recBarWait: '● Recording: link lost, reconnecting…',
    recBarOpen: 'Open',

    // Field log (fw 3.0.3: FIELDLOG.md)
    flBtn: 'Field log',
    flTitle: 'Field log',
    flIntro: 'The sensor keeps a log of about a month: the level it shows, what the radar sees, restarts and level steps. Download it here, save the file and send it for analysis.',
    flGet: 'Download field log',
    flGetNew: 'Download new data',
    flStop: 'Stop',
    flWorking: 'Downloading…',
    flProg: '{cells} cells · {kb} KB · {pages} pages · {p} %',
    flPhoneNone: 'Nothing has been downloaded from this sensor to this phone yet.',
    flPhoneHas: 'On this phone: {minutes} minutes of log, {span}.',
    flPhoneSpan: 'up to {when}',
    flPhoneSpanUnknown: 'time not known yet',
    flLastDl: 'Last download: {when}.',
    flNoDl: 'Not downloaded yet.',
    flBehind: 'Not on this phone yet: about {t} of log.',
    flDone: 'Downloaded {cells} cells ({kb} KB).',
    flDoneNew: 'New: {minutes} minutes ({days} days), {events} events, {snaps} snapshots.',
    flNothingNew: 'Nothing new since the last download.',
    flLost: 'About {t} of the log was overwritten on the sensor before it could be downloaded.',
    flDamaged: '{n} damaged cells in the log.',
    flDropped: 'The sensor could not write {n} records since it started.',
    flNewLog: 'The sensor started a new log (after a firmware change). It is kept apart; the file now holds the new log.',
    flSyncFail: 'The sensor did not take the phone’s time: records of this start may have no date.',
    flInterrupted: 'The connection was lost. Reconnect and the download carries on from where it stopped. Nothing is lost.',
    flTimeout: 'The sensor did not answer. Try again; the download carries on from where it stopped.',
    flCancelled: 'Stopped. The download carries on from here next time.',
    flFail: 'The download failed: {e}',
    flFail_unsupported: 'This app does not know the log format of this sensor ({e}). Update the app.',
    flFail_storage: 'The phone could not store the log: {e}',
    flOff_trial: 'The sensor is not logging yet: its new firmware is still on trial.',
    flOff_upload: 'The sensor is receiving a firmware update and is not logging.',
    flOff_no_slot: 'The sensor has no room for a log.',
    flOff_flash: 'The sensor cannot write its log (flash error).',
    flOff_starting: 'The sensor has just started and is still preparing its log. Try again in a minute.',
    flOff_other: 'The sensor has no log to download.',
    flMemory: 'This browser cannot keep files for later: the downloaded log stays only while this page is open. Save the file before you leave.',
    flSave: 'Save file',
    flShare: 'Share',
    flSaved: 'Saved to the Downloads folder.',
    flShared: 'Shared.',
    flSaveHint: 'The file holds everything downloaded from this sensor so far, so the newest file is enough.',
    flSaveNone: 'Download the log first.',
    flSaveFail: 'Could not prepare the file: {e}',
    flOlder: 'Earlier log on this phone ({id}): save',
    flNoteTitle: 'Note for the log',
    flNoteHint: 'Writes a note into the sensor’s log, so that the analysis knows what happened here. It shows in the plots after the next download.',
    flNoteKind: 'What happened',
    flNoteK1: 'Dipstick reading',
    flNoteK2: 'Fuel added or taken out',
    flNoteK3: 'Something else (marks this moment)',
    flNoteMm: 'Dipstick (mm)',
    flNoteL: 'Litres added (minus: taken out)',
    flNoteAdd: 'Add note',
    flNoteOk: 'Note written to the sensor’s log.',
    flNoteErr_empty: 'Type a value.',
    flNoteErr_number: 'That is not a number.',
    flNoteErr_range: 'That value is out of range (a dipstick reading is 0 to 400 mm).',
    flNoteErr_zero: 'Type the litres: more than 0 for fuel added, less than 0 for fuel taken out.',
    flNoteErr_kind: 'Choose what happened.',
    flNoteErr_send: 'The sensor did not take the note: {e}',
    flSumTitle: 'Summary',
    flSumEmpty: 'Nothing to show yet.',
    flSpan: 'Time covered',
    flSpanDated: '{d} days',
    flSpanUnknown: '{h} h, time not known',
    flMinutes: 'Minutes logged',
    flStarts: 'Starts',
    flStartsSub: 'power {p} · restart {r} · fault {f}',
    flSteps: 'Level steps (about 5.4 mm)',
    flStepsSub: '{u} up · {d} down',
    flConf: 'Confirmed',
    flConfSub: 'of the level estimates',
    flOpen: 'Wire open',
    flOpenSub: 'minutes',
    flDmg: 'Damaged cells',
    flSnaps: 'Snapshots',
    flSnapsSub: '{b} damaged',
    flChartsTitle: 'Plots',
    flRange: 'Show',
    flRange_24h: 'Last 24 hours',
    flRange_4d: 'Last 4 days',
    flRange_all: 'Everything',
    flChartLevel: 'Level shown, surface echo, floor echo (mm)',
    flChartConf: 'Confirmed estimates per hour (%)',
    flChartTv: 'Temperature (°C) and vibration (mg)',
    flChartTilt: 'Tilt X and Y (degrees)',
    flLgLevel: 'level shown',
    flLgSurf: 'surface echo',
    flLgFenv: 'floor echo',
    flLgStep: 'level step ▲ up ▼ down',
    flLgBoot: 'start',
    flLgOpen: 'wire open',
    flLgUnknown: 'time unknown',
    flLgTemp: 'temperature',
    flLgVib: 'vibration',
    flLgX: 'tilt X',
    flLgY: 'tilt Y',
    flUnknownLabel: 'time unknown',
    flAxisHours: 'hours since the first record',
    flNoData: 'No data to plot yet.',
    flCursor: '{when} · level {level} mm · surface {surf} · floor {fenv} · {temp} °C · {vib} mg · tilt {tx} / {ty}',
    flWhenUnknown: 'time unknown (start {boot}, {up} after it)',
    flChartAria: 'Plot: {what}',
    fwFlogWarn: 'This sensor keeps a field log, and a firmware update erases it. About {t} of it is not on this phone yet. Download it first.',
    fwFlogNever: 'This sensor keeps a field log, and a firmware update erases it. Nothing of it has been downloaded to this phone. Download it first.',
    fwFlogUnknown: 'This sensor keeps a field log, and a firmware update erases it. It could not be checked whether the log is on this phone. Download it first.',
    fwFlogOpen: 'Open the field log',

    // Wait pages
    wait_title: 'Working…',
    backToConnect: 'Back to Connect'
  }
};
export let STR = STRINGS.en;

export const DEFAULT_LPMM = 1.3863856924996534;
export const DIM_MIN = 10;
export const CAP_MIN = 10, CAP_MAX = 5000, CAP_DEFAULT = 240;
export const DIM_MAX = 10000;
export const SITE_ID_MAX = 16;
export const LOC_WARN_M = 50;
export const MOVED_WARN_M = 100;
export const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const SENSOR_NAME_PREFIX = 'PROCOM-SENSOR-';

export function t(key, vars) {
  let s = STR[key];
  if (s === undefined) s = key;
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
  }
  return s;
}
export function fin(x) { return typeof x === 'number' && isFinite(x); }
export function pad2(n) { return (n < 10 ? '0' : '') + n; }

// ---------------------------------------------------------------- formatters
export function fmtNum(x, d) {
  if (!fin(x)) x = 0;
  const s = Math.abs(x).toFixed(d);
  const p = s.split('.');
  p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (x < 0 && Number(s) !== 0 ? '-' : '') + p.join('.');
}
export function fmtLitres(x) { return fmtNum(x, fin(x) && Math.abs(x) >= 1000 ? 0 : 1); }
export function fmtMm(x) { return fmtNum(x, 1); }
export function fmtPct(x) { return fmtNum(x, 1); }                       // the dashboard shows the fuel percentage with one decimal
export function fmtLpmm(x) { return fmtNum(x, 3); }
export function fmtDuration(s) {
  s = fin(s) && s > 0 ? Math.floor(s) : 0;
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  if (s < 60) return t('dur_s', { s });
  if (s < 3600) return t('dur_m', { m });
  if (s < 86400) return t('dur_hm', { h, m });
  return t('dur_dh', { d, h });
}
export function fmtWait(s) {
  s = fin(s) && s > 0 ? Math.ceil(s) : 0;
  return s < 60 ? t('dur_s', { s }) : t('wait_ms', { m: Math.floor(s / 60), s: s % 60 });
}
export function fmtAgo(s) { return fin(s) && s >= 3 ? t('updatedAgo', { t: fmtDuration(s) }) : STR.updatedNow; }
export function fmtBytes(n) {
  if (!fin(n) || n < 0) return STR.na;
  if (n < 1024) return n + ' B';
  if (n < 1048576) return Math.round(n / 1024) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}
// Unix seconds -> "12 Oct 2026, 14:03 IST" (times are shown in IST).
export function fmtIST(u) {
  if (!fin(u) || u <= 0) return '';
  const d = new Date((u + 19800) * 1000);
  return d.getUTCDate() + ' ' + STR.months[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' +
    pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ' IST';
}
// Phone-local clock time; adds the date when it is not today.
export function fmtClock(ms, nowMs) {
  const d = new Date(ms), n = new Date(nowMs), hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  return d.toDateString() === n.toDateString() ? hm : d.getDate() + ' ' + STR.months[d.getMonth()] + ' ' + hm;
}
// Transfer speed, bytes per second.
export function fmtSpeed(bps) {
  if (!fin(bps) || bps <= 0) return '–';
  if (bps < 1024) return Math.round(bps) + ' B/s';
  const k = bps / 1024;
  return (k < 100 ? k.toFixed(1) : String(Math.round(k))) + ' KB/s';
}
// Time left as words: "38 s", "1 min 40 s", "1 h 5 min". The caller wraps it in fwEta ("about ... left").
export function fmtEtaSpan(s) {
  s = fin(s) && s > 0 ? Math.ceil(s) : 0;
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '');
  return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
}
export function fmtEta(s) {
  if (!fin(s)) return STR.fwEtaCalc;
  if (s < 3) return STR.fwEtaDone;
  return t('fwEta', { t: fmtEtaSpan(s) });
}

// ---------------------------------------------------------------- status JSON (PROTOCOL.md section 2)
// The level always has a value: missing numbers fall back, never to dashes.
export function levelOf(st) { return st && fin(st.level_mm) ? st.level_mm : 0; }
export function lpmmOf(st) { return st && st.tank && fin(st.tank.lpmm) && st.tank.lpmm > 0 ? st.tank.lpmm : DEFAULT_LPMM; }
export function litresOf(st) { return st && fin(st.litres) ? st.litres : levelOf(st) * lpmmOf(st); }
export function capacityOf(st) {
  if (st && fin(st.capacity_l)) return st.capacity_l;
  if (st && st.tank && fin(st.tank.cap_l)) return st.tank.cap_l;
  return st && st.tank && fin(st.tank.h_mm) ? st.tank.h_mm * lpmmOf(st) : 0;   // a sensor from before the capacity setting
}
// The bar and the percentage never leave 0-100 % (more fuel than the capacity shows 100 %, less than none 0 %).
export function clampPct(p) { return fin(p) ? Math.max(0, Math.min(100, p)) : 0; }
export function fillPctOf(st) {
  if (st && fin(st.fill_pct)) return clampPct(st.fill_pct);
  const c = capacityOf(st);
  return c > 0 ? clampPct(100 * litresOf(st) / c) : 0;
}
// A customer's downstream register: 0-4095, linear on litres, clamped (same as the 1.2.5 dashboard).
export const RAW_ADC_MAX = 4095;
export function rawAdcFromLitres(litres, capacity) {
  if (!(capacity > 0)) return 0;
  return Math.max(0, Math.min(RAW_ADC_MAX, Math.round(litres * RAW_ADC_MAX / capacity)));
}
export function rawAdcOf(st) {
  if (st && fin(st.raw_adc)) return st.raw_adc;
  return rawAdcFromLitres(litresOf(st), capacityOf(st));
}

const STATUS_CLS = { steady: 'ok', moving: 'neu', checking: 'neu', starting: 'neu', holding: 'warn', no_radar: 'warn', safe_mode: 'bad', not_calibrated: 'warn', no_reading: 'warn' };
// Status lines that already say which level is shown (no extra "last saved level" note).
const STATUS_SAYS_LAST = { holding: 1, starting: 1, no_radar: 1, safe_mode: 1, not_calibrated: 1, no_reading: 1 };
// Source "none" (any firmware; fw 4.0.1 and later also for starting, safe mode, no reading, not calibrated): there is NO level. The numbers read 0 and
// must not be shown as an empty tank. What the status word then says is worded for that (STR.stn_*), where it differs from the usual text.
export function hasLevel(st) { return !(st && st.source === 'none'); }
export function statusView(status, source) {
  const cls = STATUS_CLS[status];
  let text = cls ? STR['st_' + status] : t('st_unknown', { s: status || '?' });
  let note = '';
  if (source === 'none') {
    if (cls && STR['stn_' + status] !== undefined) text = STR['stn_' + status];
    note = status === 'not_calibrated' ? STR.noteNotCal : (status === 'no_reading' || status === 'no_radar' || status === 'safe_mode') ? '' : STR.noteNone;
  } else if ((source === 'stored' || source === 'last_confirmed') && !STATUS_SAYS_LAST[status]) note = STR.noteSaved;
  return { cls: cls || 'neu', text, note };
}

// "Recalibration recommended" (status.warn, fw 4.0.1 and later): a sum of reasons. null = nothing to show (0, or an older firmware without the field).
// {title, reasons: [sentence, ...], hint, who}; a bit this app does not know is left out (the title and the hint still show).
export const WARN_BITS = [1, 2, 4, 8];
export function warnReasons(warn) {
  if (!Number.isInteger(warn) || warn <= 0) return [];
  return WARN_BITS.filter((b) => warn & b).map((b) => STR['warn_' + b]);
}
export function warnView(st) {
  const w = st && st.warn;
  if (!Number.isInteger(w) || w <= 0) return null;
  return { title: STR.warnTitle, reasons: warnReasons(w), hint: STR.warnHint, who: STR.warnWho };
}

const RESET_BAD = { panic: 1, int_wdt: 1, task_wdt: 1, wdt: 1, brownout: 1 };
export function resetReasonText(r) { const n = String(r || 'unknown'); return STR['rr_' + n] || n; }
export function healthFlags(h, radar) {
  const f = [];
  h = h || {};
  if (h.safe_mode) f.push(STR.hf_safe);
  if (h.trial) f.push(STR.hf_trial);
  if (h.coredump) f.push(STR.hf_crash);
  if (radar && radar.link && radar.link !== 'ok') f.push(STR.hf_radar);
  if (RESET_BAD[String(h.reset_reason || '')]) f.push(t('hf_reset', { r: resetReasonText(h.reset_reason) }));
  return f;
}
export function chipName(c) {
  const ids = { esp32: 0, esp32c3: 5 }, names = { 0: 'ESP32', 5: 'ESP32-C3' };
  if (typeof c === 'string') return ids[c] !== undefined ? names[ids[c]] : c.toUpperCase();
  return names[c] || (fin(c) ? 'chip ' + c : STR.na);
}
export function buildText(variant) { return STR['var_' + variant] || variant || STR.na; }
export function numStr(x) { return fin(x) ? String(Math.round(x * 10) / 10) : ''; }
// Tilt of the sensor from upright (0 = level), from the optional tilt_deg / tilt_x_deg / tilt_y_deg keys of the status.
// null = hide it (older firmware: no tilt_deg); otherwise { main, sides, row }: the dashboard line, its smaller second part ('' when an axis is
// missing) and the Device details text. tilt_deg null while the other tilt keys exist = the sensor is moving or has no reading: "measuring".
export function tiltView(st) {
  if (!st) return null;
  if (fin(st.tilt_deg)) {
    const v = fmtNum(st.tilt_deg, 1);
    if (!fin(st.tilt_x_deg) || !fin(st.tilt_y_deg)) return { main: t('tilt', { v }), sides: '', row: t('tilt', { v }) };
    const a = { x: fmtNum(st.tilt_x_deg, 1), y: fmtNum(st.tilt_y_deg, 1) };
    return { main: t('tilt', { v }), sides: t('tiltSides', a), row: t('tiltRow', { v, ...a }) };
  }
  if (st.tilt_deg === null && ('tilt_x_deg' in st || 'tilt_y_deg' in st)) return { main: STR.tiltWait, sides: '', row: STR.tiltRowWait };
  return null;
}

export function tankText(tk) {
  tk = tk || {};
  return t('tankDims', { l: numStr(tk.l_mm), w: numStr(tk.w_mm), h: numStr(tk.h_mm) }) + ', ' + (tk.custom ? STR.tankCustom : STR.tankDefault);
}
export function grantText(g) {
  g = g || {};
  const a = [];
  if (g.settings) a.push(STR.g_settings);
  if (g.firmware) a.push(STR.g_firmware);
  if (g.firmware && g.older) a.push(STR.g_older);
  if (g.calibration) a.push(STR.g_calibration);
  return t('grantIs', { g: a.length ? a.join(', ') : STR.g_none });
}
// "12.971599, 77.594566" or "not set".
export function siteLocText(st) {
  if (st && fin(st.site_lat) && fin(st.site_lon)) return st.site_lat.toFixed(6) + ', ' + st.site_lon.toFixed(6);
  return STR.notSet;
}
// fw 4.0.11: the stays below the measurable level (status.fuel.below_n, below_last = UTC seconds of the newest one's start, 0 / absent:
// the sensor clock was not set; below = below it now). '' when the firmware sends none (older firmware) or there was none.
export function belowText(f, tzOffsetMin = new Date().getTimezoneOffset()) {
  if (!f) return '';
  const lines = [];
  if (f.below === true) lines.push(STR.totBelowNow);
  if (fin(f.below_n) && f.below_n > 0) {
    let last = '';
    if (fin(f.below_last) && f.below_last > 0) {
      const d = new Date((f.below_last - tzOffsetMin * 60) * 1000);
      last = t('totBelowLast', { t: d.getUTCDate() + ' ' + STR.months[d.getUTCMonth()] + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) });
    }
    lines.push(f.below_n === 1 ? t('totBelow1', { last }) : t('totBelowN', { n: fmtNum(f.below_n, 0), last }));
  }
  return lines.join(' ');
}
// Fuel totals for the home page (status.fuel): null when the device sends none.
export function fuelView(st) {
  const f = st && st.fuel;
  if (!f || !fin(f.filled_l) || !fin(f.drained_l)) return null;
  const n = (k1, kn, c) => (fin(c) ? (c === 1 ? STR[k1] : t(kn, { n: fmtNum(c, 0) })) : '');
  let now = '';
  if (f.active === 'fill' && fin(f.pending_l)) now = t('totFilling', { v: fmtLitres(f.pending_l) });
  else if (f.active === 'drain' && fin(f.pending_l)) now = t('totDraining', { v: fmtLitres(Math.abs(f.pending_l)) });
  else if (f.active === 'slow_drain') now = STR.totSlow;
  return { filled: fmtLitres(f.filled_l), drained: fmtLitres(f.drained_l), fills: n('totFill1', 'totFills', f.fills),
    drains: n('totDrain1', 'totDrains', f.drains), now, below: belowText(f) };
}

// ---------------------------------------------------------------- Bluetooth line
export function signalWord(rssi) {
  if (!fin(rssi)) return '';
  if (rssi >= -60) return STR.bt_sig_strong;
  if (rssi >= -75) return STR.bt_sig_good;
  if (rssi >= -85) return STR.bt_sig_weak;
  return STR.bt_sig_veryweak;
}
export function phyText(phy) {
  if (phy === '2M' || phy === '1M' || phy === 'coded') return STR['bt_phy_' + phy];
  return phy ? t('bt_phy_unknown', { p: phy }) : '';
}
// "connected · signal good (-62 dBm) · fast (2M)" from the latest `link` reply/event.
// short (the operator view, no ?verbose=1): the signal word only, without the dBm figure and the radio mode
export function linkSummary(link, { short = false } = {}) {
  const parts = [STR.bt_connected];
  if (link && fin(link.rssi)) parts.push(short ? t('bt_signalShort', { s: signalWord(link.rssi) }) : t('bt_signal', { s: signalWord(link.rssi), d: Math.round(link.rssi) }));
  else parts.push(STR.bt_signalNone);
  if (!short && link && link.phy) parts.push(phyText(link.phy));
  return parts.join(' · ');
}

// ---------------------------------------------------------------- browser and URL
// Web Bluetooth exists in Chrome on Android (and desktop Chrome/Edge) on HTTPS or localhost only.
export function browserSupport(env) {
  const nav = env && env.navigator;
  if (nav && nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function') return { ok: true };
  return { ok: false, reason: env && env.isSecureContext === false ? 'insecure' : 'no_bluetooth' };
}
// The "open this page in Google Chrome" bar of the Connect screen: {show, link}. It depends on the browser only (never on the sensor, the demo
// or debug mode) and it is only a warning: connecting works in any browser that has Web Bluetooth. A false alarm in real Chrome is the worst
// outcome, so the bar shows only when the browser is positively identified as something else:
//  1. iOS (every browser there lacks Web Bluetooth and gets the full-page message instead): never.
//  2. A browser that reports its brands (navigator.userAgentData.brands): Chrome says "Google Chrome" (headless: "HeadlessChrome", Chrome for
//     Testing: "Google Chrome for Testing"); anything else (Edge, Samsung Internet, Opera, Brave, a bare Chromium) shows the bar. Vivaldi
//     claims "Google Chrome": no bar.
//  3. No brands: only a known browser token in the user-agent text shows the bar (a Chrome-like text alone never does).
//  4. On Android the bar carries a link that reopens this same page in Chrome (an intent: URL; the #hash is dropped: it breaks the intent, and
//     the page's own routes would not carry over anyway). Computers, iOS and Samsung DeX (desktop mode): plain text, link null.
export const CHROME_BRANDS = ['google chrome', 'headlesschrome', 'google chrome for testing'];
const OTHER_BROWSER_UA = /\b(?:SamsungBrowser|Edg|EdgA|Edge|OPR|OPT|Opera|Firefox|YaBrowser|UCBrowser|UBrowser|MiuiBrowser|HeyTapBrowser|DuckDuckGo|Silk|Puffin|QQBrowser|MQQBrowser|Whale)\//;
export function chromeAdvice(env) {
  const nav = (env && env.navigator) || {};
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  const uad = nav.userAgentData && typeof nav.userAgentData === 'object' ? nav.userAgentData : null;
  const platform = uad && typeof uad.platform === 'string' ? uad.platform : '';
  if (/iPhone|iPad|iPod/.test(ua) || platform === 'iOS') return { show: false, link: null };
  const brands = uad && Array.isArray(uad.brands) ? uad.brands.map((b) => String((b && b.brand) || '').trim().toLowerCase()).filter(Boolean) : [];
  const show = brands.length ? !brands.some((b) => CHROME_BRANDS.includes(b)) : OTHER_BROWSER_UA.test(ua);
  if (!show) return { show: false, link: null };
  const loc = (env && env.location) || {};
  const android = platform === 'Android' || /Android/.test(ua);
  const link = android && loc.host
    ? 'intent://' + loc.host + (loc.pathname || '') + (loc.search || '') + '#Intent;scheme=' + String(loc.protocol || 'https:').replace(':', '') + ';package=com.android.chrome;end'
    : null;
  return { show: true, link };
}
// ?d=PROCOM-SENSOR-<12 uppercase hex> -> {name, mac}; the bare 12 digits are accepted too; anything else -> null.
export function parseSensorId(search) {
  let d = '';
  try { d = (new URLSearchParams(String(search || '')).get('d') || '').trim().toUpperCase(); } catch (e) { return null; }
  const m = /^(?:PROCOM-SENSOR-)?([0-9A-F]{12})$/.exec(d);
  return m ? { name: SENSOR_NAME_PREFIX + m[1], mac: m[1] } : null;
}
export function parseQuery(search) {
  const p = new URLSearchParams(String(search || ''));
  return { demo: p.get('demo') === 'fast' ? 'fast' : p.get('demo') === '1' ? 'normal' : '', debug: p.get('debug') === '1', rtc: p.get('rtc') === '1', verbose: p.get('verbose') === '1', sensor: parseSensorId(search) };
}

// ---------------------------------------------------------------- time and position
// Phone clock for login and fill commands: unix seconds and minutes east of UTC (Date gives minutes WEST).
export function phoneClock(nowMs, getTimezoneOffsetMin) {
  const tz = Math.round(-getTimezoneOffsetMin);
  return { t: Math.floor(nowMs / 1000), tz_min: Math.max(-840, Math.min(840, tz)) };
}
// The sensor's own clock (PROTOCOL.md 4.5, the `clock` reply or the reply of `maint_time`) compared with this phone's. r: the reply;
// phoneMs: this phone's clock when the sensor read its own (the middle of the request). Whole seconds: the sensor's `utc` is cut off at
// the second, so half a second is added back. diffS is the sensor's time minus the phone's (positive: the sensor is ahead); null when
// the sensor does not know the time. "Set" means `valid` is not false and `utc` is a time: a reply from before the field `valid`
// existed has none, and then `utc` alone decides.
export function clockInfo(r, phoneMs) {
  const o = r || {};
  const utc = Number.isInteger(o.utc) && o.utc > 0 && o.valid !== false ? o.utc : null;
  return {
    set: utc !== null,
    utc,
    src: utc === null ? 'none' : (o.src === 'rtc' || o.src === 'phone' ? o.src : 'other'),
    rtc: o.rtc === true,
    diffS: utc === null || !fin(phoneMs) ? null : Math.round(utc + 0.5 - phoneMs / 1000),
  };
}
export const CLOCK_SAME_S = 5;       // closer than this counts as "the same time" (Bluetooth delay and the whole-second clock)
// How far the sensor is from this phone, in plain words ("About 3 min behind this phone.").
export function clockDiffText(diffS) {
  if (!fin(diffS)) return '';
  const a = Math.abs(Math.round(diffS));
  if (a < CLOCK_SAME_S) return STR.clkSame;
  return t(diffS > 0 ? 'clkAhead' : 'clkBehind', { d: fmtDuration(a) });
}
// The "Source: ..." line for the card.
export function clockSrcText(c) {
  return t('clkSrc', { s: STR[c.set ? 'clkSrc_' + c.src : c.rtc ? 'clkSrc_none_rtc' : 'clkSrc_none'] });
}

const EARTH_R = 6371008.8;
export function haversineM(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
}
export function round6(x) { return Math.round(x * 1e6) / 1e6; }
export function validLatLon(lat, lon) {
  return fin(lat) && fin(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}
// A position fix is "weak" when its reported accuracy is worse than 50 m (site location).
export function fixIsWeak(acc) { return !fin(acc) || acc > LOC_WARN_M; }

// ---------------------------------------------------------------- maintenance input
export function parseDim(s) {
  s = String(s == null ? '' : s).trim().replace(',', '.');
  if (!s) return { ok: false, err: 'empty' };
  if (!/^(\d{1,6}(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, err: 'num' };
  const v = Math.round(parseFloat(s) * 10) / 10;
  if (!(v >= DIM_MIN && v <= DIM_MAX)) return { ok: false, err: 'range', v };
  return { ok: true, v };
}
export function parseCapacity(s) {
  s = String(s == null ? '' : s).trim().replace(',', '.');
  if (!s) return { ok: false, err: 'empty' };
  if (!/^(\d{1,5}(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, err: 'num' };
  const v = Math.round(parseFloat(s) * 10) / 10;
  if (!(v >= CAP_MIN && v <= CAP_MAX)) return { ok: false, err: 'range', v };
  return { ok: true, v };
}
// ---- RS-485 (Modbus) settings (PROTOCOL.md `maint_modbus`, fw 4.0.3; hello.caps `modbus`, settings grant). The lists and ranges are the firmware's
// (core/modbus_rtu.h); test/modbus.test.mjs holds them against the firmware source.
export const MODBUS_ID_MIN = 1, MODBUS_ID_MAX = 247;
export const MODBUS_BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
export const MODBUS_PARITIES = ['none', 'even', 'odd'];
export const MODBUS_STOP_BITS = [1, 2];
export const MODBUS_DEFAULT = { slave_id: 2, baud: 9600, parity: 'none', stop_bits: 1 };
export const MODBUS_STATES = ['silent', 'no_level', 'level'];
// The slave ID as typed: whole digits, 1 to 247 (a point, a sign, an exponent or a space inside is "enter a whole number").
export function parseModbusId(s) {
  s = String(s == null ? '' : s).trim();
  if (!s) return { ok: false, err: 'empty' };
  if (!/^\d{1,6}$/.test(s)) return { ok: false, err: 'num' };
  const v = Number(s);
  if (!(v >= MODBUS_ID_MIN && v <= MODBUS_ID_MAX)) return { ok: false, err: 'range', v };
  return { ok: true, v };
}
// A whole number from a number or from the digits a drop-down gives; anything else is null.
const wholeNum = (x) => (typeof x === 'number' && Number.isInteger(x) ? x : typeof x === 'string' && /^\d{1,9}$/.test(x) ? Number(x) : null);
// What the card sends, checked on the phone first with the firmware's own lists: {ok, id: {ok, v | err}, baud, parity, stop: {ok}, values: {slave_id, baud, parity, stop_bits}}
export function validateModbus({ slave_id, baud, parity, stop_bits }) {
  const id = parseModbusId(slave_id);
  const b = wholeNum(baud), st = wholeNum(stop_bits);
  const r = { id, baud: { ok: MODBUS_BAUDS.includes(b) }, parity: { ok: MODBUS_PARITIES.includes(parity) }, stop: { ok: MODBUS_STOP_BITS.includes(st) } };
  r.ok = id.ok && r.baud.ok && r.parity.ok && r.stop.ok;
  if (r.ok) r.values = { slave_id: id.v, baud: b, parity, stop_bits: st };
  return r;
}
// The line under the settings: what the bus gets now (`state` of maint_modbus / maint_state.modbus).
export function modbusStateText(state) { return MODBUS_STATES.includes(state) ? STR['mbState_' + state] : STR.mbStateUnknown; }
// "slave ID 5, 19200 baud, even parity, 2 stop bits": what the sensor says it stored
export function modbusSavedText(m) {
  return t('mbSaved', { id: m.slave_id, baud: m.baud, parity: STR['mbParityText_' + m.parity] || m.parity, stop: m.stop_bits === 2 ? STR.mbStop2 : STR.mbStop1 });
}
// ---- temperature calibration (PROTOCOL.md `maint_tempcal`, fw 4.0.4; hello.caps `tempcal`, settings grant). A one-time step at the factory: the operator enters
// the room temperature measured next to the sensor; every source the sensor can read at that moment (the accelerometer, the ESP32's own sensor) gets the offset
// "room - its reading". The range is the firmware's (core/temp_cal.h kTempRoomMinC / kTempRoomMaxC); test/tempcal.test.mjs holds it against the firmware source.
export const TEMPCAL_ROOM_MIN_C = 0, TEMPCAL_ROOM_MAX_C = 50;
export const TEMPCAL_REFUSAL_CODES = ['bad_input', 'no_reading', 'busy', 'store'];
// The room temperature as typed: a number (a point or a comma) of 0 to 50 with at most 2 decimals (the sensor keeps hundredths) -> {ok, v} or {ok: false, err: 'empty' | 'num' | 'dec' | 'range'}.
export function parseRoomTemp(s) {
  s = String(s == null ? '' : s).trim().replace(',', '.');
  if (!s) return { ok: false, err: 'empty' };
  if (!/^-?(\d{1,6}(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, err: 'num' };
  if ((s.split('.')[1] || '').length > 2) return { ok: false, err: 'dec' };
  const v = Math.round(parseFloat(s) * 100) / 100 + 0;                       // (+ 0: "-0" is 0)
  if (!(v >= TEMPCAL_ROOM_MIN_C && v <= TEMPCAL_ROOM_MAX_C)) return { ok: false, err: 'range', v };
  return { ok: true, v };
}
// The sensor's own sentence of a refusal (bad_input, no_reading, busy, store) when it sent one; anything else as the other screens say it.
export function tempcalErrText(e) {
  if (e && e.name === 'ProtocolError' && TEMPCAL_REFUSAL_CODES.includes(e.code) && e.msg && e.msg !== e.code) return e.msg;
  return errText(e);
}
const tcReading = (v) => v.toFixed(2) + ' °C';
const tcOffset = (v) => (v < 0 ? '-' : '+') + Math.abs(v).toFixed(2) + ' °C';        // "+0.50 °C", "-23.87 °C"
// What the Temperature calibration card says, from the `tempcal` object of maint_state / maint_tempcal ({calibrated (the source in use has its offset), room_c, temp_c, source,
// accel{valid (usable now), settled (a full minute of readings), raw_c, offset_c}, esp32{valid, raw_c, offset_c}}): {nowText, calText, calibrated, rows: [{name, reading, offset}], notes}
// (an en dash where a source has no reading or no offset; notes: the accelerometer is still settling, or a part reads outside its working range and is not used).
// A sensor that is not `calibrated` but holds an earlier calibration (its source in use was not read then) is told to calibrate again.
export function tempcalView(tc) {
  const o = tc && typeof tc === 'object' ? tc : {};
  const src = o.source === 'accel' || o.source === 'esp32' ? o.source : 'none';
  const nowText = src !== 'none' && fin(o.temp_c) ? t('tcNow', { v: o.temp_c, s: STR['tcSrc_' + src] }) : STR.tcNowNone;
  const calibrated = o.calibrated === true;
  const part = (x) => (x && typeof x === 'object' ? x : {});
  const holds = fin(o.room_c) || fin(part(o.accel).offset_c) || fin(part(o.esp32).offset_c);
  const calText = calibrated ? (fin(o.room_c) ? t('tcCal', { v: fmtDip(o.room_c) }) : STR.tcCalNoRoom) : holds ? STR.tcNotCalAgain : STR.tcNotCal;
  const row = (name, x) => {
    const p = part(x);
    return { name, reading: fin(p.raw_c) ? tcReading(p.raw_c) : STR.tcDash, offset: fin(p.offset_c) ? tcOffset(p.offset_c) : STR.tcDash };
  };
  const notes = [];
  if (part(o.accel).valid === true && part(o.accel).settled === false) notes.push(STR.tcSettling);
  for (const k of ['accel', 'esp32']) if (part(o[k]).valid === false && fin(part(o[k]).raw_c)) notes.push(STR['tcOutOfRange_' + k]);
  return { nowText, calText, calibrated, rows: [row(STR.tcRowAccel, o.accel), row(STR.tcRowEsp32, o.esp32)], notes };
}
// The question before anything is sent: the value repeated, and that an earlier calibration is replaced.
export function tempcalConfirmText(v) { return t('tcConfirmQ', { v: fmtDip(v) }); }
// After a calibration: what the sensor says it stored (`typed`: the value that was sent, for a reply that does not repeat it).
export function tempcalDoneText(tc, typed) {
  const o = tc && typeof tc === 'object' ? tc : {};
  const off = (x) => (x && fin(x.offset_c) ? tcOffset(x.offset_c) : STR.tcOffNone);
  return t('tcDone', { v: fmtDip(fin(o.room_c) ? o.room_c : typed), a: off(o.accel), e: off(o.esp32) });
}
// ---- fuel level calibration (PROTOCOL.md `maint_level`, fw 4.0.1 and later; hello.caps `levelcal`, calibration grant)
export const LEVEL_CAL_MIN_MM = 0, LEVEL_CAL_MAX_MM = 400;
// What the installer typed: the dipstick reading, 0 to 400 mm, a point or a comma, hundredths kept (the sensor keeps hundredths too).
export function parseDipstick(s) {
  s = String(s == null ? '' : s).trim().replace(',', '.');
  if (!s) return { ok: false, err: 'empty' };
  if (!/^(\d{1,6}(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, err: 'num' };
  const v = Math.round(parseFloat(s) * 100) / 100;
  if (!(v >= LEVEL_CAL_MIN_MM && v <= LEVEL_CAL_MAX_MM)) return { ok: false, err: 'range', v };
  return { ok: true, v };
}
// A reading as the screens say it: up to two decimals, no trailing zeros ("87.5", "87.46", "90").
export function fmtDip(v) { return fin(v) ? String(Math.round(v * 100) / 100) : ''; }
// "+2.3" / "-2.3" (one decimal, a half rounds away from zero: 7.25 is "7.3", as the numbers next to it are shown); "0.0" when it rounds to nothing.
export function fmtSigned1(x) {
  const a = Math.round(Math.abs(x) * 10 + 1e-9) / 10;
  return (a === 0 ? '' : x > 0 ? '+' : '-') + a.toFixed(1);
}
// The question before anything is sent (PROTOCOL.md 4.2: repeat the value; on a calibrated unit that shows a level, give the difference too).
// current: the level the sensor shows now (mm), or null/undefined when it has none or is not calibrated yet.
export function levelConfirmText(entered, current) {
  const q = t('lvConfirmSet', { v: fmtDip(entered) });
  if (!fin(current)) return q;
  const d = fmtSigned1(entered - current);
  return q + ' ' + (d === '0.0' ? t('lvConfirmSame', { c: fmtMm(current) }) : t('lvConfirmDiff', { c: fmtMm(current), d }));
}
// The sensor's own sentence for a refused entry is customer-ready (firmware core/levelcal.cpp; 4.0.9 and later core/level8.cpp, with
// the numbers in it); an own sentence stands in when it sent none. 4.0.1-4.0.8 send the first five codes, 4.0.9 and later the others too.
export const LEVEL_ERR_CODES = ['no_reading', 'moving', 'height', 'store', 'bad_input',
  'interrupted', 'no_radar_calibration', 'too_little_fuel', 'echoes_not_found', 'too_much_fuel', 'fuel_moving', 'dipstick_mismatch'];
export function levelErrText(e) {
  if (e && e.name === 'ProtocolError' && LEVEL_ERR_CODES.includes(e.code)) return e.msg && e.msg !== e.code ? e.msg : STR['lve_' + e.code];
  return errText(e);
}
// What the Fuel level calibration card says. lv: the `level` object of maint_state / maint_level ({calibrated, valid, level_mm, entered_mm,
// floor_off_mm, warn}) or null; st: the live status; live: the status is newer than lv (then its fields win: the level moves every second).
// -> {known, calibrated, valid, levelMm (null when no level is shown), warn, text, reasons}
export function levelCardView(lv, st, live) {
  if (!lv || typeof lv !== 'object') return { known: false, calibrated: false, valid: false, levelMm: null, warn: 0, text: STR.lvReading, reasons: [] };
  const useSt = !!(live && st);
  const calibrated = useSt && typeof st.calibrated === 'boolean' ? st.calibrated : !!lv.calibrated;
  const valid = calibrated && (useSt ? st.source !== 'none' : !!lv.valid);
  const levelMm = valid ? (useSt && fin(st.level_mm) ? st.level_mm : (fin(lv.level_mm) ? lv.level_mm : null)) : null;
  const warn = calibrated ? (useSt && Number.isInteger(st.warn) ? st.warn : (Number.isInteger(lv.warn) ? lv.warn : 0)) : 0;
  const text = !calibrated ? STR.lvNotCal : levelMm === null ? STR.lvCalNoRead : t('lvCal', { v: fmtMm(levelMm) });
  return { known: true, calibrated, valid: levelMm !== null, levelMm, warn, text, reasons: warnReasons(warn) };
}
export function validateTank(l, w, h) {
  const r = { l: parseDim(l), w: parseDim(w), h: parseDim(h) };
  r.ok = r.l.ok && r.w.ok && r.h.ok;
  if (r.l.ok && r.w.ok) {
    r.lpmm = r.l.v * r.w.v / 1e6;
    if (r.h.ok) r.cap = r.h.v * r.lpmm;
  }
  return r;
}
// Site ID (PROTOCOL.md maint_site): up to 16 characters, letters, digits, space and - _ . / only, the first a letter or a digit and the
// last not a space. That also keeps spreadsheet formulas (a cell starting with = + - @) out of the CSV. Spaces and other white space at
// either end are removed first (a phone keyboard likes to add one after a word), so the value that is sent never ends in a space.
// Empty is allowed here (it means "clear"); the screen asks for an explicit Clear.
const SITE_ID_CHARS = /^[A-Za-z0-9 _./-]*$/;
export function validateSiteId(text) {
  const s = String(text == null ? '' : text).trim();
  const errs = [];
  if (s.length > SITE_ID_MAX) errs.push('long');
  if (!SITE_ID_CHARS.test(s)) errs.push('char');
  else if (s.length && !/^[A-Za-z0-9]/.test(s)) errs.push('first');
  if (errs.length) return { ok: false, err: errs[0], errs, value: s };
  return { ok: true, empty: s === '', value: s };
}
export function resetPhraseOk(s) { return String(s == null ? '' : s).trim().toUpperCase() === 'RESET'; }

// Challenge "FS-XXXXX-...-XX" -> groups that keep their dashes, so a selection copies the exact text.
export function codeGroups(c) {
  const a = String(c || '').split('-');
  return a.map((g, i) => (i < a.length - 1 ? g + '-' : g));
}
// Response check: 104 Crockford symbols. The sensor decodes leniently (case, '-', spaces, O->0, I/L->1); this only warns
// before a wasted attempt, and pulls the code out of a pasted message when it can.
const RESP_SEP = /[-\s\u00ad\u200b-\u200d\u2010-\u2015\u2060\u2212\ufe58\ufe63\uff0d\ufeff]/g;
export function respNorm(s) { return String(s || '').toUpperCase().replace(RESP_SEP, '').replace(/O/g, '0').replace(/[IL]/g, '1'); }
function respCount(n) {
  let good = 0, bad = 0;
  for (let i = 0; i < n.length; i++) {
    if (B32.indexOf(n.charAt(i)) >= 0) good++; else bad++;
  }
  return { good, bad };
}
export function respCheck(s) {
  const raw = String(s || '').trim(), c = respCount(respNorm(raw));
  if (c.good === 104 && !c.bad) return { ok: true, code: raw, n: 104, bad: 0 };
  const m = /(?:^|[^0-9A-Za-z])([0-9A-Za-z]{4}(?:[-\s\u00ad\u200b-\u200d\u2010-\u2015\u2060\u2212\ufe58\ufe63\uff0d\ufeff]+[0-9A-Za-z]{4}){25}|[0-9A-Za-z]{104})(?![0-9A-Za-z])/.exec(raw);
  if (m) {
    const c2 = respCount(respNorm(m[1]));
    if (c2.good === 104 && !c2.bad) return { ok: true, code: m[1], n: 104, bad: 0, extracted: true };
  }
  return { ok: false, code: raw, n: c.good, bad: c.bad };
}
// auth_response error code -> message key (+ lockout seconds when the reply says so).
export function loginErrorKey(code) {
  if (code === 'locked') return 'lg_locked';
  if (code === 'no_challenge') return 'lg_noChal';
  if (code === 'format') return 'lg_format';
  return 'lg_wrong';
}

// Plain-language text for any failure of a request (ProtocolError, timeout, lost connection). Duck-typed, no imports.
export function errText(e) {
  if (!e) return STR.errNet;
  if (e.name === 'ProtocolError') {
    const k = 'e_' + e.code;
    if (STR[k] !== undefined) return STR[k];
    return t('e_other', { m: e.msg || e.code || '?' });
  }
  if (e.name === 'DisconnectedError') return STR.errGone;
  return STR.errNet;
}

// ---------------------------------------------------------------- firmware package (.fwpkg)
export function verParse(s) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(s == null ? '' : s).trim());
  return m ? ((+m[1] & 0xffff) * 65536 + (+m[2] & 0xff) * 256 + (+m[3] & 0xff)) : -1;
}
export function verStr(u) { return fin(u) && u >= 0 ? Math.floor(u / 65536) + '.' + ((u >>> 8) & 0xff) + '.' + (u & 0xff) : ''; }

export const FWPKG_HEADER = 128;   // header bytes parsed here; a 64-byte signature follows (192 bytes before the image)
// .fwpkg header: 128 bytes, little-endian (unchanged from 1.2).
export function parseFwpkgHeader(b) {
  if (!b || b.length < 128) return { ok: false, err: 'short' };
  let s = '';
  for (let i = 0; i < 8; i++) s += String.fromCharCode(b[i]);
  if (s !== 'MRMFWPK1') return { ok: false, err: 'magic' };
  const u16 = (o) => b[o] | b[o + 1] << 8;
  const u32 = (o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  if (u16(8) !== 1 || u16(10) !== 128) return { ok: false, err: 'header' };
  const prod = 'MRM-FUEL';
  for (let i = 0; i < 16; i++) {
    if (b[12 + i] !== (i < prod.length ? prod.charCodeAt(i) : 0)) return { ok: false, err: 'product' };
  }
  if (u16(30) !== 0) return { ok: false, err: 'reserved' };               // flags: none are defined
  for (let i = 84; i < 128; i++) {
    if (b[i]) return { ok: false, err: 'reserved' };
  }
  let sha = '', git = '';
  for (let i = 40; i < 72; i++) sha += (b[i] < 16 ? '0' : '') + b[i].toString(16);
  for (let i = 76; i < 84 && b[i]; i++) git += String.fromCharCode(b[i]);
  const v = u32(32), size = u32(36);
  return {
    ok: true, chipId: b[28], variantId: b[29], variant: b[29] === 0 ? 'production' : b[29] === 1 ? 'debug' : 'unknown',
    flags: u16(30), versionU32: v, version: verStr(v), imageSize: size, sha256: sha, built: u32(72), git,
    total: 192 + size
  };
}
// Pre-checks before anything is sent (the sensor repeats them and decides; this saves the transfer time). They are the sensor's own
// header rules (core/fwpkg.cpp pkg_check_prefix): the right chip, a known variant, not older than the running version unless the
// approval allows it, an image of at least 64 bytes that fits the update area. A debug package on a production sensor, or the
// other way round, is allowed (Procom decides which signed package a customer gets): it only gets a warning. The signature is
// not checked here. dev = {fw, chip, variant} from hello; slotBytes = maint_state.ota.slot_bytes (0 or missing: unknown).
export function checkPackage(h, fileSize, dev, grant, slotBytes) {
  const errs = [], warns = [];
  dev = dev || {};
  grant = grant || {};
  if (!h || !h.ok) return { ok: false, errs: ['notpkg'], warns };
  const ids = { esp32: 0, esp32c3: 5 };
  if (dev.chip !== undefined && ids[dev.chip] !== h.chipId) errs.push('chip');
  if (h.variantId > 1) errs.push('variant');                 // any board takes debug and production; only an unknown value is refused
  const cur = verParse(dev.fw);
  if (cur >= 0 && h.versionU32 < cur) {
    if (grant.older) warns.push('older'); else errs.push('older');
  }
  if (cur >= 0 && h.versionU32 === cur) warns.push('same');
  const slot = fin(slotBytes) && slotBytes > 0 ? slotBytes : 0;
  if (h.imageSize < 64) errs.push('size');
  else if (slot && (h.imageSize > slot || fileSize > slot + 192)) errs.push('big');          // the image goes into the area; 192 bytes of header and signature do not
  if (fileSize !== h.total && !errs.includes('size')) errs.push('size');
  if (h.variantId <= 1 && dev.variant && h.variant !== dev.variant) warns.push('variant');
  return { ok: errs.length === 0, errs, warns };
}
// "ESP32-C3 - production - version 2.0.1": what the chosen file is, from its header.
export function fwSummary(h) { return t('fwSummary', { chip: chipName(h.chipId), variant: h.variant, v: h.version }); }
// The sensor's ota_err / ota_end error code -> words.
export function otaReason(code) { return STR['ota_' + code] || (code ? String(code) : STR.na); }

// ---------------------------------------------------------------- fill reports
// The operator's litres: 0-100000 L, 2 decimals at most.
export function parseLitres(s) {
  s = String(s == null ? '' : s).trim().replace(',', '.');
  if (!/^(\d{1,6}(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return { ok: false };
  const v = parseFloat(s);
  return v >= 0 && v <= 100000 ? { ok: true, v } : { ok: false };
}
// Bit 2 is unused in 2.0; bits 9 to 15 are not defined yet and are ignored (PROTOCOL.md 6.2).
const FLAG_BITS = [0, 1, 3, 4, 5, 6, 7, 8, 9];
export function fillFlagNames(flags) {
  const out = [];
  for (const i of FLAG_BITS) if ((flags >>> i) & 1) out.push(STR['frf_' + i]);
  return out;
}
export function fillShareText(rep) { return rep.line + '\n' + rep.code; }
export function waUrl(rep) { return 'https://wa.me/?text=' + encodeURIComponent(fillShareText(rep)); }
// "14 Oct 14:05–14:20" in the phone's time zone at Start (tz_min east of UTC).
export function fillWhen(r) {
  if (!r || !fin(r.phone_start) || r.phone_start <= 0) return STR.frTimeNA;
  const tz = fin(r.tz_min) ? r.tz_min : 330;
  const f = (u) => {
    const d = new Date((u + tz * 60) * 1000);
    return { day: d.getUTCDate() + ' ' + STR.months[d.getUTCMonth()], hm: pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) };
  };
  const a = f(r.phone_start), b = r.phone_end > 0 ? f(r.phone_end) : null;
  return a.day + ' ' + a.hm + (b ? '–' + (b.day === a.day ? '' : b.day + ' ') + b.hm : '');
}
export function fillL(x) { return fin(x) ? fmtNum(x, 1) + ' L' : STR.frNotEntered; }
export function fillFigs(r) { return t('frFigs', { o: fillL(r.operator_l) }); }
// The on-screen line hides the sensor's own litres and the warning flags (they stay in the signed code for customer IT).
// " · sensor N.N L" is always this exact shape; " · flags: ..." is always last when present.
export function fillLineDisplay(line) {
  return (line || '').replace(/ · sensor \d+\.\d+ L/, '').replace(/ · flags:.*$/, '');
}
export function fillErrText(e) {
  if (e && e.name === 'ProtocolError') {
    const k = 'fre_' + e.code;
    if (STR[k] !== undefined) return STR[k];
  }
  return errText(e);
}

// Does the sensor offer a feature (PROTOCOL.md 12 `hello.caps`)? A hello without `caps` is an older firmware: the 2.0.0 set.
export const DEFAULT_CAPS = ['status', 'fill', 'maint', 'ota', 'link', 'regs', 'clock'];   // 'capacity' came later: older sensors lack it
export function hasCap(hello, word) {
  const caps = hello && Array.isArray(hello.caps) ? hello.caps : DEFAULT_CAPS;
  return caps.indexOf(word) >= 0;
}
// What the Reset to defaults dialog and its "done" text say, for the sensor that is connected: the RS-485 (Modbus) settings only on a sensor that has them (hello.caps
// `modbus`), the temperature calibration among the kept things only on a sensor that has it (`tempcal`). An older sensor gets the words of the firmware it runs.
// -> {text, keep, modbus (show the Modbus line of the list), sub (the done text)}
export function resetTexts(hello) {
  const modbus = hasCap(hello, 'modbus'), tempcal = hasCap(hello, 'tempcal');
  return {
    text: modbus ? STR.rstText : STR.rstTextBase,
    keep: tempcal ? STR.rstKeep : STR.rstKeepBase,
    modbus,
    sub: hasCap(hello, 'install83') ? STR.w_resetSubCan : modbus ? STR.w_resetSub : STR.w_resetSubBase,
    level: hasCap(hello, 'install83') ? STR.rstL3Can : STR.rstL3,
    after: hasCap(hello, 'install83') ? STR.rstAfterCan : STR.rstAfter,
  };
}


// ---- resistive output calibration and output test (PROTOCOL.md 4.2 `maint_rescal`; the same rules as firmware core/outputs.cpp)
// The 14 branches of the output (gate Gn = branch n), nominal ohms. A reading is taken with a meter's probes: probes + branch. The probes' own
// resistance is read first, with the probes touching, and taken off every reading (a 4-wire meter shows about 0).
export const RESCAL_NOM = [100e3, 47e3, 27e3, 13e3, 6.8e3, 3.6e3, 1.8e3, 1e3, 470, 249, 150, 75, 47, 20];
export const RESCAL_TOL = 0.03, RESCAL_ABS = 5, RESCAL_PROBE_MAX = 5, RESCAL_PROBE_MIN = -1;
// Resistive Sensor Emulation (`maint_output`): which resistive float sender the output stands in for; both linear, 10 ohm at 0 %.
export const EMULATIONS = ['electronic', 'sam1'];
export const RESCAL_TEST_POINTS = [10, 25, 50, 75, 100, 125, 150, 175, 200];       // the output test: the output's range, 10 to 200 ohm
// the order of the steps: the probes touching, then branches 14 down to 1
export function rescalSteps() {
  const st = [{ kind: 'probe' }];
  for (let n = RESCAL_NOM.length; n >= 1; n--) st.push({ kind: 'one', n });
  return st;
}
// What a reading of branch n (1..14) may be: the resistor +-max(3 %, 5 ohm), plus the probes (0 when not read yet).
export function rescalTol(r) { return Math.max(r * RESCAL_TOL, RESCAL_ABS); }
export function rescalLimits(n, probe, nom = RESCAL_NOM) {
  const r = nom[n - 1], p = probe === null || probe === undefined ? 0 : probe;
  return { lo: r - rescalTol(r) + p, hi: r + rescalTol(r) + p };
}
// One point of the output test: the output = the meter reading with the probes off; the difference is to what the sensor calculated for it.
export function rescalTestRow(target, calc, reading, probe) {
  const out = reading - (probe || 0);
  return { target, calc, reading, out, diff: out - calc };
}
export function rescalTestWorst(rows) { return rows.reduce((m, r) => Math.max(m, Math.abs(r.diff)), 0); }
// What the operator typed: a number with a point or a comma. {ok, v} or {ok: false, err: 'empty' | 'nan'}
export function parseOhm(text, allowZero = false) {      // allowZero: the probes touching can read 0 (a 4-wire meter)
  const s = String(text === undefined || text === null ? '' : text).trim().replace(',', '.');
  if (!s) return { ok: false, err: 'empty' };
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return { ok: false, err: 'nan' };
  const v = Number(s);
  return fin(v) && (v > 0 || (allowZero && v === 0)) ? { ok: true, v } : { ok: false, err: 'nan' };
}
const trim = (x, d) => String(Math.round(x * 10 ** d) / 10 ** d);
export function fmtOhm(v) { return v >= 1000 ? trim(v / 1000, 2) + ' kΩ' : trim(v, 2) + ' Ω'; }       // 20 Ω, 6.8 kΩ, 100 kΩ
export function fmtReading(v) { return trim(v, v >= 1000 ? 1 : 2) + ' Ω'; }
export function fmtPlain(v) { return trim(v, v >= 1000 ? 1 : 2); }
export function fmtDiff(v) { return (Math.round(v * 100) / 100 < 0 ? '−' : '+') + trim(Math.abs(v), 2) + ' Ω'; }      // +0.07 Ω, −0.31 Ω
