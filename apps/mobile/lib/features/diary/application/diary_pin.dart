import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../../core/network/api_client.dart';

const kDiaryPinSaltKey = 'diary_pin_salt';
const kDiaryPinHashKey = 'diary_pin_hash';

/// How many wrong PINs are allowed in a row before a short wait.
const kPinAttempts = 5;
const kPinWait = Duration(minutes: 1);

/// The diary's PIN lives only on this phone (salted hash in secure storage).
/// It keeps a brother, sister or friend who picks up the phone out of the
/// diary. The real privacy rule is on the server: no parent or teacher route
/// can read a diary, whatever the PIN.
class DiaryPinStore {
  DiaryPinStore(this._storage, {Random? random, DateTime Function()? clock})
    : _random = random ?? Random.secure(),
      _clock = clock ?? DateTime.now;

  final FlutterSecureStorage _storage;
  final Random _random;
  final DateTime Function() _clock;
  int _wrong = 0;
  DateTime? _lockedUntil;

  static bool isValid(String pin) => RegExp(r'^\d{4}$').hasMatch(pin);

  String _hash(String salt, String pin) =>
      sha256.convert(utf8.encode('$salt:$pin')).toString();

  Future<bool> hasPin() async =>
      (await _storage.read(key: kDiaryPinHashKey)) != null;

  Future<void> setPin(String pin) async {
    if (!isValid(pin)) throw ArgumentError('The PIN is 4 digits.');
    final salt = base64Url.encode(List.generate(16, (_) => _random.nextInt(256)));
    await _storage.write(key: kDiaryPinSaltKey, value: salt);
    await _storage.write(key: kDiaryPinHashKey, value: _hash(salt, pin));
    _wrong = 0;
    _lockedUntil = null;
  }

  /// How long to wait before the next try, or null when trying is allowed.
  Duration? waitLeft() {
    final until = _lockedUntil;
    if (until == null) return null;
    final left = until.difference(_clock());
    return left.isNegative ? null : left;
  }

  /// True only for the right PIN. After [kPinAttempts] wrong ones in a row it
  /// refuses everything (even the right PIN) for [kPinWait].
  Future<bool> verify(String pin) async {
    if (waitLeft() != null) return false;
    final salt = await _storage.read(key: kDiaryPinSaltKey);
    final hash = await _storage.read(key: kDiaryPinHashKey);
    final ok = salt != null && hash != null && _hash(salt, pin) == hash;
    if (ok) {
      _wrong = 0;
      return true;
    }
    _wrong += 1;
    if (_wrong >= kPinAttempts) {
      _wrong = 0;
      _lockedUntil = _clock().add(kPinWait);
    }
    return false;
  }

  /// Forgets the PIN (on sign-out, so the next person on this phone starts clean).
  Future<void> clear() async {
    await _storage.delete(key: kDiaryPinSaltKey);
    await _storage.delete(key: kDiaryPinHashKey);
    _wrong = 0;
    _lockedUntil = null;
  }
}

final diaryPinStoreProvider = Provider<DiaryPinStore>(
  (ref) => DiaryPinStore(ref.watch(secureStorageProvider)),
);

/// Unlocked only while the diary screen is open: leaving it locks the diary.
final diaryUnlockedProvider = StateProvider.autoDispose<bool>((ref) => false);
