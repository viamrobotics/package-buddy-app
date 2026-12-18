import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CameraClient, GenericServiceClient, createRobotClient, type RobotClient } from '@viamrobotics/sdk';
import { boxStyle, clock, isStale, levelColor, levelMark, parseScene, request, type Command, type Scene } from './scene';
import './style.css';

const SERVICE = 'package-buddy-main';
const CALL = { timeoutMs: 4000 };

// Viam's hosting serves the app at /machine/<id>/ and keeps that machine's key in a cookie named <id>.
async function connect(): Promise<RobotClient> {
  const machineId = window.location.pathname.split('/')[2] ?? '';
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(`${machineId}=`));
  if (!machineId || !cookie) throw new Error('No machine credentials. Open this app from Viam and pick a machine.');
  const { hostname, credentials } = JSON.parse(decodeURIComponent(cookie.slice(machineId.length + 1)));
  return createRobotClient({ host: hostname, credentials, signalingAddress: 'https://app.viam.com:443' });
}

// Runs `task` every `ms` while the tab is visible, never two at once.
function every(ms: number, task: () => Promise<void>) {
  let busy = false;
  const id = setInterval(async () => {
    if (busy || document.hidden) return;
    busy = true;
    await task().finally(() => (busy = false));
  }, ms);
  return () => clearInterval(id);
}

const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Panel({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h2>
        {title} <small>{note}</small>
      </h2>
      {children}
    </section>
  );
}

function App() {
  const robot = useRef<RobotClient | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [goodAt, setGoodAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState('');
  const [picture, setPicture] = useState<{ url: string; width: number; height: number } | null>(null);
  const camera = scene?.shelf?.camera ?? null;

  const send = async (command: Command) => {
    robot.current ??= await connect();
    return new GenericServiceClient(robot.current, SERVICE).doCommand(request(command), CALL);
  };

  useEffect(() => {
    const ticking = setInterval(() => setNow(Date.now()), 1000);
    const polling = every(1000, async () => {
      try {
        setScene(parseScene(await send('scene')));
        setGoodAt(Date.now());
        setError(null);
      } catch (e) {
        setError(words(e));
      }
    });
    return () => {
      clearInterval(ticking);
      polling();
    };
  }, []);

  useEffect(() => {
    if (!camera) return;
    return every(1000, async () => {
      if (!robot.current) return;
      try {
        const { images } = await new CameraClient(robot.current, camera).getImages(undefined, undefined, CALL);
        const blob = new Blob([images[0].image as BlobPart], { type: images[0].mimeType || 'image/jpeg' });
        const { width, height } = await createImageBitmap(blob);
        setPicture((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { url: URL.createObjectURL(blob), width, height };
        });
      } catch {
        // The last picture stays up; a dead connection shows as stale data.
      }
    });
  }, [camera]);

  const stop = async () => {
    try {
      const reply = (await send('stop')) as { error?: string } | null;
      setNotice(reply?.error ? `STOP refused: ${reply.error}` : `STOP sent at ${clock(Date.now() / 1000)}`);
    } catch (e) {
      setNotice(`STOP failed: ${words(e)}`);
    }
  };

  if (!scene) return <p className="banner">{error ?? 'Connecting to the robot'}</p>;
  const { status, interlock, guard, run, shelf, last } = scene;
  const stale = error !== null || isStale(goodAt, now);
  return (
    <div className={stale ? 'stale' : ''}>
      <header>
        <strong style={{ background: levelColor(status.level) }}>{status.mode}</strong>
        <span style={{ color: levelColor(status.level) }}>{status.message}</span>
        <small>{status.detail}</small>
        <button onClick={stop}>STOP</button>
      </header>
      {stale && <p className="banner">STALE: {error ?? 'no answer from the robot for over 5 seconds'}</p>}
      {notice && <p className="banner">{notice}</p>}
      <main>
        <div className="column">
          <Panel title="Shelf camera" note={shelf ? `seen ${shelf.seen ?? '--'} // records ${shelf.records ?? '--'}` : ''}>
            {shelf && picture ? (
              <div className="picture">
                <img src={picture.url} alt={`What ${camera} sees`} />
                {shelf.unsure.map((b, i) => (
                  <i key={`u${i}`} className="unsure" style={boxStyle(b, picture.width, picture.height)} />
                ))}
                {shelf.packages.map((b, i) => (
                  <i key={i} style={boxStyle(b, picture.width, picture.height)}>
                    <b>{b.confidence.toFixed(2)}</b>
                  </i>
                ))}
              </div>
            ) : (
              <p className="waiting">{shelf ? 'Waiting for a picture' : 'No shelf camera is configured'}</p>
            )}
          </Panel>
          <Panel title="Sequence" note={run.recipient ? `for ${run.recipient} to pickup ${run.location ?? '?'}` : ''}>
            <ol className="steps">
              {scene.steps.map((step, i) => (
                <li key={step.key} className={step.state}>
                  <small>{String(i + 1).padStart(2, '0')}</small>
                  {step.label}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="column">
          <Panel title="Safety interlock" note={`guard ${guard.state || 'none'}`}>
            <p className="big" style={{ color: levelColor(interlock.level) }}>
              {interlock.state}
            </p>
            {guard.reasons.map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
          </Panel>
          <Panel title="Deliveries" note={`${scene.delivered_today} today`}>
            {last ? (
              <p style={{ color: levelColor(last.ok ? 'ok' : 'err') }}>
                {clock(last.at)} {last.recipient ?? 'unknown'} {last.ok ? `to pickup ${last.location ?? '?'}` : last.error}
              </p>
            ) : (
              <p>No delivery on record</p>
            )}
            <table>
              <tbody>
                {Object.entries(scene.inventory ?? {}).map(([slot, item]) => (
                  <tr key={slot}>
                    <td>Pickup {slot}</td>
                    <td>{item.recipient ?? 'unknown'}</td>
                    <td>{item.status}</td>
                    <td>{clock(item.placed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Event log" note={`${scene.events.length} entries`} className="log">
            <div className="scroll">
              <ol className="events">
                {scene.events.map((event, i) => (
                  <li key={i} style={{ color: levelColor(event.level) }} title={event.text}>
                    <time>{clock(event.at)}</time>
                    <b>{levelMark(event.level)}</b>
                    <span>{event.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </Panel>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
