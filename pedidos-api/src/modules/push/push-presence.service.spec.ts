import { PushPresenceService } from './push-presence.service';

describe('PushPresenceService', () => {
  let presence: PushPresenceService;
  const BUSINESS = 'business-1';
  const OTHER_BUSINESS = 'business-2';

  beforeEach(() => {
    jest.useFakeTimers();
    presence = new PushPresenceService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('remembers a device that was seen inside the window', () => {
    presence.markSeen('device-1', BUSINESS);

    expect(presence.isPresent('device-1', BUSINESS)).toBe(true);
  });

  it('does not remember a device that was never seen', () => {
    expect(presence.isPresent('device-1', BUSINESS)).toBe(false);
  });

  it('forgets a device that was seen outside the window', () => {
    presence.markSeen('device-1', BUSINESS);

    jest.advanceTimersByTime(60_000 + 1);

    expect(presence.isPresent('device-1', BUSINESS)).toBe(false);
  });

  it('refreshes the moment of a device that is seen again', () => {
    presence.markSeen('device-1', BUSINESS);
    jest.advanceTimersByTime(50_000);

    presence.markSeen('device-1', BUSINESS);
    jest.advanceTimersByTime(50_000);

    // The second look is the one that counts: the device is still looking.
    expect(presence.isPresent('device-1', BUSINESS)).toBe(true);
  });

  it('answers with the window it is asked about', () => {
    presence.markSeen('device-1', BUSINESS);
    jest.advanceTimersByTime(90_000);

    expect(presence.isPresent('device-1', BUSINESS, 60_000)).toBe(false);
    expect(presence.isPresent('device-1', BUSINESS, 120_000)).toBe(true);
  });

  it('does not confuse the businesses: a device of one is not in the other', () => {
    // A browser can be shared by two businesses: the panel of one of them
    // must not mute the push of the other one (the push would be lost in
    // silence).
    presence.markSeen('device-1', BUSINESS);

    expect(presence.isPresent('device-1', BUSINESS)).toBe(true);
    expect(presence.isPresent('device-1', OTHER_BUSINESS)).toBe(false);
  });

  it('does not grow without bound: the old devices are swept away', () => {
    for (let index = 0; index < 200; index += 1) {
      presence.markSeen(`device-${index}`, BUSINESS);
      jest.advanceTimersByTime(5_000);
    }

    // Only the devices seen in the last minutes are still remembered.
    expect(presence.size).toBeLessThan(200);
  });
});
