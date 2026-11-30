// Source of questions.csv. Edit here, then run:  node docs/tester-content/sslc-physics/build-questions.js
// Row: [stem_en, stem_ml, options_en, options_ml or 0, difficulty, explanation_en, explanation_ml]
// The FIRST option is the correct one; the script moves it to a rotating position.
const fs = require('fs');
const path = require('path');

const E = 'EASY';
const M = 'MEDIUM';
const H = 'HARD';

const chapters = [
  ['Physics', 'Sound Waves', [
    ['The SI unit of frequency is:', 'ആവൃത്തിയുടെ SI യൂണിറ്റ്:', ['hertz', 'second', 'metre', 'decibel'], ['ഹെർട്സ്', 'സെക്കൻഡ്', 'മീറ്റർ', 'ഡെസിബൽ'], E, 'Frequency is measured in hertz (Hz).', 'ആവൃത്തി ഹെർട്സിൽ അളക്കുന്നു.'],
    ['Sound waves in air are:', 'വായുവിലെ ശബ്ദതരംഗങ്ങൾ:', ['longitudinal waves', 'transverse waves', 'electromagnetic waves', 'light waves'], ['അനുദൈർഘ്യ തരംഗങ്ങൾ', 'അനുപ്രസ്ഥ തരംഗങ്ങൾ', 'വൈദ്യുതകാന്തിക തരംഗങ്ങൾ', 'പ്രകാശ തരംഗങ്ങൾ'], E, 'Air particles move along the direction of the wave.', 'വായുകണങ്ങൾ തരംഗദിശയിൽ ചലിക്കുന്നു.'],
    ['A wave has frequency 500 Hz and wavelength 0.7 m. Its speed is:', 'ആവൃത്തി 500 Hz, തരംഗദൈർഘ്യം 0.7 m. വേഗം:', ['350 m/s', '714 m/s', '500.7 m/s', '35 m/s'], 0, M, 'v = f × λ = 500 × 0.7 = 350 m/s.', 'v = f × λ = 350 m/s.'],
    ['A body completes one oscillation in 0.02 s. Its frequency is:', 'ഒരു ദോലനത്തിന് 0.02 s. ആവൃത്തി:', ['50 Hz', '20 Hz', '200 Hz', '2 Hz'], 0, M, 'f = 1 / T = 1 / 0.02 = 50 Hz.', 'f = 1 / T = 50 Hz.'],
    ['The persistence of hearing is about:', 'ശ്രവണസ്ഥിരത ഏകദേശം:', ['1/10 s', '1/16 s', '1 s', '1/100 s'], 0, E, 'A sound stays in our hearing for about one tenth of a second.', 'ശബ്ദാനുഭവം ഏകദേശം 1/10 s നിലനിൽക്കുന്നു.'],
    ['If sound travels at 350 m/s, the minimum distance to a reflecting surface for an echo is:', 'ശബ്ദവേഗം 350 m/s എങ്കിൽ പ്രതിധ്വനി കേൾക്കാൻ പ്രതലത്തിലേക്കുള്ള കുറഞ്ഞ ദൂരം:', ['17.5 m', '35 m', '3.5 m', '175 m'], 0, H, 'The sound goes and returns in 0.1 s: 350 × 0.1 / 2 = 17.5 m.', '350 × 0.1 / 2 = 17.5 m.'],
    ['Which frequency is ultrasonic?', 'താഴെ പറയുന്നവയിൽ അൾട്രാസോണിക് ആവൃത്തി:', ['40,000 Hz', '10 Hz', '500 Hz', '15,000 Hz'], 0, E, 'Ultrasonic sound is above 20,000 Hz.', '20,000 Hz-ന് മുകളിലുള്ളതാണ് അൾട്രാസോണിക്.'],
    ['SONAR is used to:', 'SONAR ഉപയോഗിക്കുന്നത്:', ['find depth and objects under water', 'measure temperature', 'produce electricity', 'magnify images'], ['ജലത്തിനടിയിലെ ആഴവും വസ്തുക്കളും കണ്ടെത്താൻ', 'താപനില അളക്കാൻ', 'വൈദ്യുതി ഉണ്ടാക്കാൻ', 'പ്രതിബിംബം വലുതാക്കാൻ'], E, 'SONAR times reflected ultrasonic waves.', 'പ്രതിഫലിക്കുന്ന അൾട്രാസോണിക് തരംഗങ്ങളുടെ സമയം അളക്കുന്നു.'],
    ['A body vibrates with large amplitude when forced at its natural frequency. This is:', 'സ്വാഭാവിക ആവൃത്തിയിൽ പ്രേരണ ലഭിക്കുമ്പോൾ വലിയ ആയതിയിൽ കമ്പനം ചെയ്യുന്നത്:', ['resonance', 'reverberation', 'echo', 'dispersion'], ['റെസൊണൻസ്', 'അനുരണനം', 'പ്രതിധ്വനി', 'പ്രകീർണ്ണനം'], M, 'This strong response is called resonance.', 'ഇതാണ് റെസൊണൻസ്.'],
    ['In a transverse wave, particles of the medium vibrate:', 'അനുപ്രസ്ഥ തരംഗത്തിൽ കണികകൾ കമ്പനം ചെയ്യുന്നത്:', ['at right angles to the wave direction', 'along the wave direction', 'in circles only', 'not at all'], ['തരംഗദിശയ്ക്ക് ലംബമായി', 'തരംഗദിശയിൽ', 'വൃത്തത്തിൽ മാത്രം', 'ചലിക്കുന്നില്ല'], E, 'Their motion is perpendicular to the direction of travel.', 'ചലനം തരംഗദിശയ്ക്ക് ലംബമാണ്.'],
  ]],
  ['Physics', 'Lenses', [
    ['A convex lens is also called a:', 'കോൺവെക്സ് ലെൻസിന്റെ മറ്റൊരു പേര്:', ['converging lens', 'diverging lens', 'plane lens', 'cylindrical lens'], ['കോൺവർജിങ് ലെൻസ്', 'ഡൈവർജിങ് ലെൻസ്', 'സമതല ലെൻസ്', 'സിലിണ്ടർ ലെൻസ്'], E, 'It brings parallel rays together.', 'സമാന്തര രശ്മികളെ ഒരുമിപ്പിക്കുന്നു.'],
    ['The unit of power of a lens is:', 'ലെൻസിന്റെ പവറിന്റെ യൂണിറ്റ്:', ['dioptre', 'watt', 'metre', 'candela'], ['ഡയോപ്റ്റർ', 'വാട്ട്', 'മീറ്റർ', 'കാൻഡല'], E, 'Lens power is measured in dioptres.', 'ലെൻസ് പവർ ഡയോപ്റ്ററിൽ.'],
    ['The power of a convex lens of focal length 20 cm is:', 'ഫോക്കസ് ദൂരം 20 cm ഉള്ള കോൺവെക്സ് ലെൻസിന്റെ പവർ:', ['+5 D', '+20 D', '-5 D', '+0.2 D'], 0, M, 'P = 1 / 0.2 m = +5 D.', 'P = 1 / 0.2 = +5 D.'],
    ['The power of a concave lens of focal length 25 cm is:', 'ഫോക്കസ് ദൂരം 25 cm ഉള്ള കോൺകേവ് ലെൻസിന്റെ പവർ:', ['-4 D', '+4 D', '-25 D', '-0.25 D'], 0, M, 'f = -0.25 m, so P = -4 D.', 'f = -0.25 m; P = -4 D.'],
    ['The lens equation is:', 'ലെൻസ് സമവാക്യം:', ['1/f = 1/v - 1/u', '1/f = 1/v + 1/u', 'f = u + v', '1/f = 1/u - 1/v'], 0, E, 'With New Cartesian signs, 1/f = 1/v - 1/u.', 'ന്യൂ കാർട്ടീഷ്യൻ രീതിയിൽ 1/f = 1/v - 1/u.'],
    ['An object is 30 cm from a convex lens of focal length 20 cm. The image distance is:', '20 cm ഫോക്കസ് ദൂരമുള്ള കോൺവെക്സ് ലെൻസിൽ നിന്ന് വസ്തു 30 cm. പ്രതിബിംബ ദൂരം:', ['60 cm', '12 cm', '50 cm', '10 cm'], 0, H, '1/v = 1/20 - 1/30 = 1/60, so v = 60 cm.', '1/v = 1/20 - 1/30 = 1/60.'],
    ['A magnification of -2 means the image is:', 'ആവർധനം -2 ആണെങ്കിൽ പ്രതിബിംബം:', ['inverted and twice as tall', 'erect and twice as tall', 'inverted and half as tall', 'erect and half as tall'], ['തലകീഴായത്, ഇരട്ടി ഉയരം', 'നിവർന്നത്, ഇരട്ടി ഉയരം', 'തലകീഴായത്, പകുതി ഉയരം', 'നിവർന്നത്, പകുതി ഉയരം'], M, 'The minus sign means inverted; 2 is the size ratio.', 'ന്യൂന ചിഹ്നം തലകീഴായതിനെ സൂചിപ്പിക്കുന്നു.'],
    ['For an object at 2F of a convex lens, the image is:', 'കോൺവെക്സ് ലെൻസിന്റെ 2F-ൽ വസ്തു വെച്ചാൽ പ്രതിബിംബം:', ['at 2F, same size and inverted', 'at F, very small', 'at infinity', 'virtual and enlarged'], ['2F-ൽ, അതേ വലിപ്പം, തലകീഴായത്', 'F-ൽ, വളരെ ചെറുത്', 'അനന്തതയിൽ', 'മിഥ്യ, വലുത്'], M, 'Object and image are equally far on opposite sides.', 'വസ്തുവും പ്രതിബിംബവും തുല്യ ദൂരത്തിൽ.'],
    ['Lenses of power +5 D and -2 D are placed in contact. The combined power is:', '+5 D, -2 D ലെൻസുകൾ ചേർത്തുവെച്ചാൽ ആകെ പവർ:', ['+3 D', '+7 D', '-3 D', '-10 D'], 0, M, 'P = 5 + (-2) = +3 D.', 'P = 5 + (-2) = +3 D.'],
    ['A ray passing through the optic centre of a thin lens:', 'പ്രകാശിക കേന്ദ്രത്തിലൂടെ കടക്കുന്ന രശ്മി:', ['goes on without deviation', 'passes through the focus', 'is reflected back', 'becomes parallel to the axis'], ['വ്യതിചലിക്കാതെ കടന്നുപോകുന്നു', 'ഫോക്കസിലൂടെ കടക്കുന്നു', 'പ്രതിഫലിക്കുന്നു', 'അക്ഷത്തിന് സമാന്തരമാകുന്നു'], E, 'A ray through the optic centre is not deviated.', 'പ്രകാശിക കേന്ദ്രത്തിലൂടെയുള്ള രശ്മിക്ക് വ്യതിയാനമില്ല.'],
  ]],
  ['Physics', 'The World of Colours and Vision', [
    ['The splitting of white light into its colours is called:', 'ധവളപ്രകാശം ഘടകവർണ്ണങ്ങളായി പിരിയുന്നത്:', ['dispersion', 'reflection', 'diffusion', 'absorption'], ['പ്രകീർണ്ണനം', 'പ്രതിഫലനം', 'വ്യാപനം', 'ആഗിരണം'], E, 'Dispersion produces a spectrum.', 'പ്രകീർണ്ണനം വർണ്ണരാജി ഉണ്ടാക്കുന്നു.'],
    ['Which colour deviates the most in a prism?', 'പ്രിസത്തിൽ ഏറ്റവും കൂടുതൽ വ്യതിയാനമുള്ള നിറം:', ['Violet', 'Red', 'Yellow', 'Green'], ['വയലറ്റ്', 'ചുവപ്പ്', 'മഞ്ഞ', 'പച്ച'], E, 'Violet has the shortest wavelength and deviates most.', 'വയലറ്റിന് തരംഗദൈർഘ്യം ഏറ്റവും കുറവ്.'],
    ['The primary colours of light are:', 'പ്രകാശത്തിന്റെ പ്രാഥമിക വർണ്ണങ്ങൾ:', ['red, green, blue', 'red, yellow, blue', 'cyan, magenta, yellow', 'red, white, black'], ['ചുവപ്പ്, പച്ച, നീല', 'ചുവപ്പ്, മഞ്ഞ, നീല', 'സയൻ, മജന്ത, മഞ്ഞ', 'ചുവപ്പ്, വെള്ള, കറുപ്പ്'], E, 'Red, green and blue are the primary colours of light.', 'ചുവപ്പ്, പച്ച, നീല.'],
    ['Mixing red and green light gives:', 'ചുവപ്പും പച്ചയും പ്രകാശം ചേർന്നാൽ:', ['yellow', 'magenta', 'cyan', 'white'], ['മഞ്ഞ', 'മജന്ത', 'സയൻ', 'വെള്ള'], E, 'Red + green = yellow.', 'ചുവപ്പ് + പച്ച = മഞ്ഞ.'],
    ['The clear sky looks blue because of:', 'തെളിഞ്ഞ ആകാശം നീലയായി കാണാൻ കാരണം:', ['scattering of light', 'reflection from the sea', 'dispersion in a rainbow', 'total internal reflection'], ['പ്രകാശത്തിന്റെ വിസരണം', 'കടലിൽ നിന്നുള്ള പ്രതിഫലനം', 'മഴവില്ലിലെ പ്രകീർണ്ണനം', 'പൂർണ്ണ ആന്തരിക പ്രതിഫലനം'], M, 'Air molecules scatter short wavelengths more.', 'വായുതന്മാത്രകൾ ചെറിയ തരംഗദൈർഘ്യത്തെ കൂടുതൽ വിസരിപ്പിക്കുന്നു.'],
    ['Red is used for danger signals because red light:', 'അപായസൂചനയ്ക്ക് ചുവപ്പ് ഉപയോഗിക്കാൻ കാരണം:', ['scatters the least', 'scatters the most', 'travels only in air', 'has the shortest wavelength'], ['വിസരണം ഏറ്റവും കുറവ്', 'വിസരണം ഏറ്റവും കൂടുതൽ', 'വായുവിൽ മാത്രം സഞ്ചരിക്കുന്നു', 'തരംഗദൈർഘ്യം ഏറ്റവും കുറവ്'], M, 'Red can be seen from far away because little of it is scattered.', 'വിസരണം കുറവായതിനാൽ ദൂരെനിന്ന് കാണാം.'],
    ['The persistence of vision is about:', 'വീക്ഷണസ്ഥിരത ഏകദേശം:', ['1/16 s', '1/10 s', '1 s', '1/1000 s'], 0, E, 'An image stays on the retina for about 1/16 s.', 'റെറ്റിനയിലെ അനുഭവം ഏകദേശം 1/16 s നിലനിൽക്കുന്നു.'],
    ['Myopia is corrected using a:', 'ഹ്രസ്വദൃഷ്ടി പരിഹരിക്കാൻ ഉപയോഗിക്കുന്നത്:', ['concave lens', 'convex lens', 'plane glass', 'prism'], ['കോൺകേവ് ലെൻസ്', 'കോൺവെക്സ് ലെൻസ്', 'സമതല ഗ്ലാസ്', 'പ്രിസം'], M, 'A concave lens lets the image form on the retina.', 'കോൺകേവ് ലെൻസ് പ്രതിബിംബം റെറ്റിനയിൽ രൂപപ്പെടുത്തുന്നു.'],
    ['The near point of a normal human eye is about:', 'സാധാരണ കണ്ണിന്റെ നിയർ പോയിന്റ്:', ['25 cm', '2.5 cm', '1 m', '10 m'], 0, E, 'Clear vision starts at about 25 cm.', 'ഏകദേശം 25 cm.'],
    ['Which phenomenon makes the path of a light beam visible in a dusty room?', 'പൊടിനിറഞ്ഞ മുറിയിൽ പ്രകാശപാത കാണാൻ കാരണമായ പ്രതിഭാസം:', ['Tyndall effect', 'Persistence of vision', 'Resonance', 'Refraction in a lens'], ['ടിൻഡൽ പ്രഭാവം', 'വീക്ഷണസ്ഥിരത', 'റെസൊണൻസ്', 'ലെൻസിലെ അപവർത്തനം'], M, 'Small particles scatter the light.', 'ചെറുകണങ്ങൾ പ്രകാശം വിസരിപ്പിക്കുന്നു.'],
  ]],
  ['Physics', 'Magnetic Effect of Electric Current', [
    ['Who discovered the magnetic effect of electric current?', 'വൈദ്യുതപ്രവാഹത്തിന്റെ കാന്തികഫലം കണ്ടെത്തിയത്:', ['Oersted', 'Faraday', 'Ohm', 'Joule'], ['ഓസ്റ്റഡ്', 'ഫാരഡെ', 'ഓം', 'ജൂൾ'], E, 'Oersted saw a compass needle move near a current.', 'കറന്റിനടുത്ത് കോമ്പസ് സൂചി വ്യതിചലിക്കുന്നത് ഓസ്റ്റഡ് കണ്ടു.'],
    ['In the right hand thumb rule, the thumb points along the:', 'വലതുകൈ പെരുവിരൽ നിയമത്തിൽ പെരുവിരൽ സൂചിപ്പിക്കുന്നത്:', ['current', 'magnetic field', 'force', 'motion of the coil'], ['കറന്റിന്റെ ദിശ', 'കാന്തികമണ്ഡലം', 'ബലം', 'ചുരുളിന്റെ ചലനം'], E, 'The curled fingers then show the field.', 'മടക്കിയ വിരലുകൾ മണ്ഡലദിശ കാണിക്കുന്നു.'],
    ['In Fleming\'s left hand rule, the thumb shows the direction of:', 'ഫ്ലെമിങ്ങിന്റെ ഇടതുകൈ നിയമത്തിൽ പെരുവിരൽ:', ['force on the conductor', 'current', 'magnetic field', 'voltage'], ['ചാലകത്തിലെ ബലം', 'കറന്റ്', 'കാന്തികമണ്ഡലം', 'വോൾട്ടത'], M, 'Forefinger is field, middle finger current, thumb force.', 'ചൂണ്ടുവിരൽ മണ്ഡലം, നടുവിരൽ കറന്റ്, പെരുവിരൽ ബലം.'],
    ['An electric motor converts:', 'വൈദ്യുത മോട്ടോർ മാറ്റുന്നത്:', ['electrical energy to mechanical energy', 'mechanical energy to electrical energy', 'heat to light', 'sound to electricity'], ['വൈദ്യുതോർജ്ജം യാന്ത്രികോർജ്ജമായി', 'യാന്ത്രികോർജ്ജം വൈദ്യുതോർജ്ജമായി', 'താപം പ്രകാശമായി', 'ശബ്ദം വൈദ്യുതിയായി'], E, 'A motor produces motion from electricity.', 'മോട്ടോർ വൈദ്യുതിയിൽ നിന്ന് ചലനം ഉണ്ടാക്കുന്നു.'],
    ['The part that reverses the current in a DC motor coil every half turn is the:', 'DC മോട്ടോറിൽ ഓരോ അർധഭ്രമണത്തിലും കറന്റ് ദിശ മാറ്റുന്ന ഭാഗം:', ['split ring commutator', 'soft iron core', 'fuse', 'field magnet'], ['സ്പ്ലിറ്റ് റിങ് കമ്മ്യൂട്ടേറ്റർ', 'പച്ചിരുമ്പ് കോർ', 'ഫ്യൂസ്', 'ഫീൽഡ് കാന്തം'], M, 'The commutator keeps the coil turning the same way.', 'ചുരുൾ ഒരേ ദിശയിൽ കറങ്ങാൻ സഹായിക്കുന്നു.'],
    ['Looking at one end of a solenoid, the current is clockwise. That end is a:', 'സോളിനോയിഡിന്റെ ഒരു അറ്റത്ത് കറന്റ് പ്രദക്ഷിണദിശയിൽ. ആ അറ്റം:', ['south pole', 'north pole', 'neutral point', 'positive terminal'], ['ദക്ഷിണധ്രുവം', 'ഉത്തരധ്രുവം', 'ന്യൂട്രൽ പോയിന്റ്', 'പോസിറ്റീവ് ടെർമിനൽ'], M, 'Clockwise current gives a south pole.', 'പ്രദക്ഷിണദിശ ദക്ഷിണധ്രുവം.'],
    ['Which change increases the magnetic strength of a solenoid?', 'സോളിനോയിഡിന്റെ കാന്തശക്തി കൂട്ടുന്നത്:', ['Inserting a soft iron core', 'Reducing the current', 'Reducing the number of turns', 'Using a wooden core'], ['പച്ചിരുമ്പ് കോർ വെക്കുക', 'കറന്റ് കുറയ്ക്കുക', 'ചുറ്റുകൾ കുറയ്ക്കുക', 'തടി കോർ ഉപയോഗിക്കുക'], E, 'Soft iron concentrates the magnetic field.', 'പച്ചിരുമ്പ് മണ്ഡലം കേന്ദ്രീകരിക്കുന്നു.'],
    ['Which device works on the motor principle?', 'മോട്ടോർ തത്വത്തിൽ പ്രവർത്തിക്കുന്ന ഉപകരണം:', ['Moving coil loudspeaker', 'Electric iron', 'Filament lamp', 'Fuse'], ['ചലിക്കും ചുരുൾ ലൗഡ്‌സ്പീക്കർ', 'ഇസ്തിരിപ്പെട്ടി', 'ഫിലമെന്റ് വിളക്ക്', 'ഫ്യൂസ്'], M, 'The voice coil moves because of the force in a magnetic field.', 'കാന്തികമണ്ഡലത്തിലെ ബലം വോയിസ് കോയിലിനെ ചലിപ്പിക്കുന്നു.'],
    ['If the current in a conductor in a magnetic field is reversed, the force:', 'കാന്തികമണ്ഡലത്തിലെ ചാലകത്തിലെ കറന്റ് ദിശ മാറ്റിയാൽ ബലം:', ['reverses direction', 'stays the same', 'becomes zero', 'doubles'], ['ദിശ മാറുന്നു', 'മാറ്റമില്ല', 'പൂജ്യമാകുന്നു', 'ഇരട്ടിയാകുന്നു'], M, 'Force direction depends on current direction.', 'ബലത്തിന്റെ ദിശ കറന്റ് ദിശയെ ആശ്രയിക്കുന്നു.'],
    ['The force on a current-carrying conductor is zero when it is:', 'വൈദ്യുതവാഹിയായ ചാലകത്തിലെ ബലം പൂജ്യമാകുന്നത്:', ['parallel to the magnetic field', 'at right angles to the field', 'made of copper', 'connected to a battery'], ['കാന്തികമണ്ഡലത്തിന് സമാന്തരമാകുമ്പോൾ', 'മണ്ഡലത്തിന് ലംബമാകുമ്പോൾ', 'ചെമ്പുകൊണ്ടാകുമ്പോൾ', 'ബാറ്ററിയുമായി ഘടിപ്പിക്കുമ്പോൾ'], H, 'No force acts when the current is along the field.', 'കറന്റ് മണ്ഡലദിശയിലായാൽ ബലമില്ല.'],
  ]],
  ['Physics', 'Electric Energy: Consumption and Conservation', [
    ['According to Joule\'s law, the heat produced in a conductor is:', 'ജൂൾ നിയമപ്രകാരം ചാലകത്തിലെ താപം:', ['H = I²Rt', 'H = IRt', 'H = I/Rt', 'H = IR²t'], 0, E, 'Heat is proportional to I², R and t.', 'താപം I², R, t എന്നിവയ്ക്ക് ആനുപാതികം.'],
    ['A current of 2 A flows through 10 ohm for 5 s. The heat produced is:', '10 ഓം പ്രതിരോധകത്തിലൂടെ 2 A, 5 s. താപം:', ['200 J', '100 J', '40 J', '1000 J'], 0, M, 'H = 2² × 10 × 5 = 200 J.', 'H = 4 × 10 × 5 = 200 J.'],
    ['One kilowatt hour is equal to:', 'ഒരു കിലോവാട്ട് ഔവർ:', ['3.6 × 10⁶ J', '3.6 × 10³ J', '1000 J', '3600 J'], 0, M, '1000 W × 3600 s = 3.6 × 10⁶ J.', '1000 W × 3600 s.'],
    ['A 1000 W heater works for 2 hours. The energy used is:', '1000 W ഹീറ്റർ 2 മണിക്കൂർ. ഉപയോഗിച്ച ഊർജ്ജം:', ['2 units', '20 units', '0.5 unit', '2000 units'], ['2 യൂണിറ്റ്', '20 യൂണിറ്റ്', '0.5 യൂണിറ്റ്', '2000 യൂണിറ്റ്'], E, '1 kW × 2 h = 2 kWh.', '1 kW × 2 h = 2 kWh.'],
    ['A 460 W appliance works on 230 V. The current is:', '230 V-ൽ 460 W ഉപകരണം. കറന്റ്:', ['2 A', '0.5 A', '4 A', '690 A'], 0, M, 'I = P / V = 460 / 230 = 2 A.', 'I = P / V = 2 A.'],
    ['The resistance of a lamp rated 100 W, 200 V is:', '100 W, 200 V വിളക്കിന്റെ പ്രതിരോധം:', ['400 ohm', '2 ohm', '200 ohm', '20000 ohm'], ['400 ഓം', '2 ഓം', '200 ഓം', '20000 ഓം'], H, 'R = V² / P = 40000 / 100 = 400 ohm.', 'R = V² / P = 400 ഓം.'],
    ['Nichrome is used in heating coils because it has:', 'ഹീറ്റിങ് കോയിലിൽ നിക്രോം ഉപയോഗിക്കാൻ കാരണം:', ['high resistivity and high melting point', 'low resistivity and low melting point', 'no resistance', 'magnetic properties'], ['ഉയർന്ന പ്രതിരോധകതയും ദ്രവണാങ്കവും', 'കുറഞ്ഞ പ്രതിരോധകതയും ദ്രവണാങ്കവും', 'പ്രതിരോധമില്ല', 'കാന്തിക സ്വഭാവം'], E, 'It gets very hot without melting.', 'ഉരുകാതെ വളരെ ചൂടാകുന്നു.'],
    ['A fuse is connected:', 'ഫ്യൂസ് ഘടിപ്പിക്കുന്നത്:', ['in series with the circuit', 'in parallel with the circuit', 'only to the earth wire', 'across the mains'], ['സർക്കീട്ടിൽ ശ്രേണിയായി', 'സമാന്തരമായി', 'എർത്ത് വയറിൽ മാത്രം', 'മെയിൻസിനു കുറുകെ'], M, 'The whole current must pass through it.', 'മുഴുവൻ കറന്റും അതിലൂടെ കടക്കണം.'],
    ['Five 20 W LED lamps are used for 5 hours. The energy used is:', '20 W ന്റെ 5 LED വിളക്കുകൾ 5 മണിക്കൂർ. ഊർജ്ജം:', ['0.5 unit', '5 units', '0.1 unit', '500 units'], ['0.5 യൂണിറ്റ്', '5 യൂണിറ്റ്', '0.1 യൂണിറ്റ്', '500 യൂണിറ്റ്'], M, '100 W × 5 h = 500 Wh = 0.5 kWh.', '100 W × 5 h = 0.5 kWh.'],
    ['Which lamp gives the most light for the same electric energy?', 'ഒരേ ഊർജ്ജത്തിന് കൂടുതൽ പ്രകാശം നൽകുന്നത്:', ['LED lamp', 'Filament lamp', 'Halogen lamp', 'Heating coil'], ['LED വിളക്ക്', 'ഫിലമെന്റ് വിളക്ക്', 'ഹാലൊജൻ വിളക്ക്', 'ഹീറ്റിങ് കോയിൽ'], E, 'LEDs waste much less energy as heat.', 'LED-ൽ താപമായി നഷ്ടം വളരെ കുറവ്.'],
  ]],
];

const header = ['stem_en', 'stem_ml', 'option_a_en', 'option_b_en', 'option_c_en', 'option_d_en',
  'option_a_ml', 'option_b_ml', 'option_c_ml', 'option_d_ml', 'correct', 'difficulty',
  'subject', 'topic', 'explanation_en', 'explanation_ml', 'source', 'tags'];
const POSITIONS = [1, 3, 0, 2, 3, 0, 2, 1, 2, 0, 1, 3];
const cell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const place = (list, at) => {
  const rest = list.slice(1);
  rest.splice(at, 0, list[0]);
  return rest;
};

const rows = [header];
let n = 0;
for (const [subject, topic, questions] of chapters) {
  for (const [stemEn, stemMl, en, ml, difficulty, exEn, exMl] of questions) {
    const at = POSITIONS[n++ % POSITIONS.length];
    rows.push([stemEn, stemMl, ...place(en, at), ...(ml ? place(ml, at) : ['', '', '', '']),
      'ABCD'[at], difficulty, subject, topic, exEn, exMl, 'Sargow practice set', 'tester-wave-1']);
  }
}
fs.writeFileSync(path.join(__dirname, 'questions.csv'), rows.map((r) => r.map(cell).join(',')).join('\n') + '\n', 'utf8');
console.log(`${n} questions in ${chapters.length} chapters`);
