"""Installs the APK on a running emulator and walks through a first lesson, with the network off.

    python3 e2e/android_smoke.py PictoConnect-v1.0.0.apk

Screenshots go to e2e/screenshots/. Uses only adb and the Python standard library.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

APP = 'com.angrykiwiwithlegs.pictoconnect'
SHOTS = Path(__file__).parent / 'screenshots'


def adb(*args, check=True, binary=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=180)
    if check and r.returncode:
        raise RuntimeError(f"adb {' '.join(args)}: {r.stderr.decode()}{r.stdout.decode()}")
    return r.stdout if binary else r.stdout.decode(errors='replace')


def screen():
    adb('shell', 'rm', '-f', '/sdcard/ui.xml')
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', check=False)
    xml = adb('shell', 'cat', '/sdcard/ui.xml', check=False)
    return list(ET.fromstring(xml).iter('node')) if xml.startswith('<?xml') else []


def find(match, timeout=30, quiet=False):
    end = time.time() + timeout
    while True:
        nodes = screen()
        for n in nodes:
            text = [n.get('resource-id', ''), n.get('content-desc', ''), n.get('text', '')]
            if any(re.fullmatch(match, t) for t in text):
                return n
            # The emulator's own apps sometimes stall while it starts up; dismiss that and carry on.
            if n.get('resource-id') == 'android:id/aerr_wait':
                tap_node(n)
        if time.time() > end:
            if quiet:
                raise AssertionError(match)
            shot('failed')
            print(adb('logcat', '-d', '-b', 'crash')[-3000:], adb('shell', 'dumpsys window | grep mCurrentFocus', check=False))
            seen = [n.get('resource-id') or n.get('content-desc') or n.get('text') for n in nodes]
            raise AssertionError(f'"{match}" is not on the screen. On it: {[s for s in seen if s]}')
        time.sleep(1)


def tap_node(n):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))


def tap(match):
    tap_node(find(match))
    time.sleep(1)


def back_to(match):
    # The first press may only close the keyboard.
    for last in (False, True):
        adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
        time.sleep(1)
        try:
            return find(match, 20 if last else 3, quiet=not last)
        except AssertionError:
            if last:
                raise


def shot(name):
    SHOTS.mkdir(exist_ok=True)
    (SHOTS / f'android-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))


def say(sentence, picture):
    tap('sentence-input')
    adb('shell', 'input', 'text', sentence.replace(' ', '%s'))
    # With the keyboard up, a tap on a button it covers would hit the keyboard, and no picture would come.
    assert 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'), 'the on-screen keyboard did not open'
    shot('3-typing')
    tap('send')
    print('  ', sentence, '->', find(f'picture: ({picture})').get('content-desc'))


def main(apk):
    adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable')
    # Emulators have a hardware keyboard; show the on-screen one too, since it can cover the buttons.
    adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
    adb('install', '-r', apk)
    adb('logcat', '-c')

    print('First start')
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    # The first-run demo moves all the time, and uiautomator can only read a screen that stands still. So this taps the
    # middle of the screen, as a person would, until the home screen can be read.
    end = time.time() + 90
    while APP not in adb('shell', 'dumpsys window | grep mCurrentFocus', check=False) and time.time() < end:
        time.sleep(1)
    time.sleep(5)
    shot('1-first-run')
    width, height = map(int, re.findall(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))[-1])
    while time.time() < end + 60:
        try:
            find('start-session', 1, quiet=True)
            break
        except AssertionError:
            adb('shell', 'input', 'tap', str(width // 2), str(height // 2))
    find('start-session')
    shot('2-home')

    print('A lesson')
    tap('start-session')
    say('Do you want water', 'water')
    shot('4-lesson')
    tap('respond-yes')
    say('Is this your dog', 'dog')
    tap('respond-lost')
    shot('5-lost')
    tap('say-board')
    shot('6-i-want-to-say')
    back_to('sentence-input')
    back_to('start-session')

    print('The words are still there after closing the app')
    tap('cards')
    find('.*water.*')
    shot('7-my-words')
    back_to('my-data')
    tap('my-data')
    adb('shell', 'input', 'swipe', str(width // 2), str(height * 3 // 4), str(width // 2), str(height // 4), '300')
    find('about')
    shot('8-my-data')
    adb('shell', 'am', 'force-stop', APP)
    adb('install', '-r', apk)
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    tap('cards')
    find('.*water.*')

    log = adb('logcat', '-d', '-b', 'crash')
    assert APP not in log, log
    asks = adb('shell', 'dumpsys', 'package', APP)
    for permission in ('INTERNET', 'CAMERA'):
        assert f'android.permission.{permission}' not in asks, f'the offline app asks for {permission}'
    print('OK')


if __name__ == '__main__':
    main(sys.argv[1])
