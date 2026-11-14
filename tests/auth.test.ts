import { describe, it, expect } from 'vitest';
import { isLoopback, isAuthorized, makePin, needsPin, sameOrigin, PinGuard } from '../server/auth';

describe('needsPin', () => {
  it('kodlanmış yol PIN kontrolünü atlatamaz', () => {
    expect(needsPin('/%61pi/bootstrap')).toBe(true);
    expect(needsPin('/%6Dedia/x.mp4')).toBe(true);
    expect(needsPin('/api/bootstrap?x=1')).toBe(true);
  });
  it('arayüz sayfaları PIN istemez', () => {
    expect(needsPin('/kumanda')).toBe(false);
    expect(needsPin('/assets/index.js')).toBe(false);
  });
  it('bozuk kodlama PIN ister', () => expect(needsPin('/%E0%A4%A')).toBe(true));
});

describe('sameOrigin', () => {
  it('Origin yoksa (tarayıcı dışı) kabul', () => expect(sameOrigin(undefined, 'localhost:5050')).toBe(true));
  it('aynı host kabul', () => expect(sameOrigin('http://localhost:5050', 'localhost:5050')).toBe(true));
  it('başka site reddedilir', () => expect(sameOrigin('https://kotu.example', 'localhost:5050')).toBe(false));
});

describe('PinGuard', () => {
  it('5 yanlış denemeden sonra 60 sn kilitler', () => {
    const g = new PinGuard();
    for (let i = 0; i < 5; i++) g.fail('1.2.3.4', 1000);
    expect(g.blocked('1.2.3.4', 1000)).toBe(true);
    expect(g.blocked('5.6.7.8', 1000)).toBe(false);
    expect(g.blocked('1.2.3.4', 1000 + 61_000)).toBe(false);
  });
  it('4 yanlış deneme kilitlemez', () => {
    const g = new PinGuard();
    for (let i = 0; i < 4; i++) g.fail('1.2.3.4', 0);
    expect(g.blocked('1.2.3.4', 0)).toBe(false);
  });
});

describe('auth', () => {
  it('loopback adresleri tanır', () => {
    expect(isLoopback('127.0.0.1')).toBe(true);
    expect(isLoopback('::1')).toBe(true);
    expect(isLoopback('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopback('192.168.1.20')).toBe(false);
  });
  it('laptop PIN istemez', () => {
    expect(isAuthorized('127.0.0.1', undefined, '1234')).toBe(true);
  });
  it('LAN cihazı PIN olmadan reddedilir', () => {
    expect(isAuthorized('192.168.1.20', undefined, '1234')).toBe(false);
  });
  it('LAN cihazı yanlış PIN ile reddedilir', () => {
    expect(isAuthorized('192.168.1.20', '9999', '1234')).toBe(false);
  });
  it('LAN cihazı doğru PIN ile kabul edilir', () => {
    expect(isAuthorized('192.168.1.20', '1234', '1234')).toBe(true);
  });
  it('makePin 4 haneli üretir', () => {
    for (let i = 0; i < 50; i++) expect(makePin()).toMatch(/^\d{4}$/);
  });
});
