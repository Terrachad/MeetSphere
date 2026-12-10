import 'server-only';
import { AccessToken, DataPacket_Kind, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { encodeSignal, HOST_TOPIC, type HostNotice } from '@/features/call/signals';

const PASS_LIFETIME = '1h';

export type CallPass = { url: string; token: string };

function settings() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  return url && key && secret ? { url, key, secret } : null;
}

export function callsConfigured(): boolean {
  return settings() !== null;
}

/** A pass into one meeting's call: join, send and receive media and room notices, nothing else. */
export async function createCallPass(person: { id: string; name: string }, meetingCode: string): Promise<CallPass> {
  const config = settings();
  if (!config) throw new Error('LiveKit is not configured');
  const token = new AccessToken(config.key, config.secret, { identity: person.id, name: person.name, ttl: PASS_LIFETIME });
  token.addGrant({ room: meetingCode, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  return { url: config.url, token: await token.toJwt() };
}

function roomService() {
  const config = settings();
  if (!config) throw new Error('LiveKit is not configured');
  // The room API is plain HTTPS at the same address the call uses over WebSocket.
  return new RoomServiceClient(config.url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:'), config.key, config.secret);
}

export async function muteMicrophone(meetingCode: string, identity: string): Promise<void> {
  const service = roomService();
  const person = await service.getParticipant(meetingCode, identity).catch(() => null);
  const mic = person?.tracks.find((track) => track.source === TrackSource.MICROPHONE);
  if (mic && !mic.muted) await service.mutePublishedTrack(meetingCode, identity, mic.sid, true);
}

/** Mutes every microphone in the call but `keep`'s. */
export async function muteEveryoneBut(meetingCode: string, keep: string): Promise<void> {
  const service = roomService();
  const people = await service.listParticipants(meetingCode).catch(() => []);
  await Promise.all(
    people
      .filter((person) => person.identity !== keep)
      .flatMap((person) =>
        person.tracks
          .filter((track) => track.source === TrackSource.MICROPHONE && !track.muted)
          .map((track) => service.mutePublishedTrack(meetingCode, person.identity, track.sid, true)),
      ),
  );
}

/** A notice from the server itself, to everyone or to `to`. It arrives with no sender, which nobody can fake. */
export async function sendHostNotice(meetingCode: string, notice: HostNotice, to?: string[]): Promise<void> {
  await roomService().sendData(meetingCode, encodeSignal(notice), DataPacket_Kind.RELIABLE, {
    topic: HOST_TOPIC,
    destinationIdentities: to,
  });
}

/** How many people are in the meeting's call right now; none when it hasn't been started. */
export async function peopleInCall(meetingCode: string): Promise<number> {
  if (!callsConfigured()) return 0;
  const people = await roomService()
    .listParticipants(meetingCode)
    .catch(() => []);
  return people.length;
}

export const callIsEmpty = async (meetingCode: string) => (await peopleInCall(meetingCode)) === 0;

export async function removeFromCall(meetingCode: string, identity: string): Promise<void> {
  await roomService().removeParticipant(meetingCode, identity);
}

export async function endCall(meetingCode: string): Promise<void> {
  await roomService().deleteRoom(meetingCode);
}
