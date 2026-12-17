# package-buddy-app

The [package-buddy](https://github.com/viamrobotics/package-buddy) status display in a
browser, for someone who is not standing at the robot, with a STOP button. It is a
[Viam Application](https://docs.viam.com/build-apps/hosting/): static files that Viam
hosts and puts behind its own login.

The robot works out its state and its words once. The page asks for them once a second
with the module's `scene` command and only lays them out, so the page and the robot's
monitor cannot disagree. It sends two commands and no others: `scene`, and `stop` when
someone presses STOP. Neither moves the arm.

## Develop

```sh
npm ci
npm test
npm run dev
```

The page needs a machine to talk to. In a second terminal, the Viam CLI serves the dev
server the way Viam's hosting does, cookies included, and opens it in a browser:

```sh
viam login
viam module local-app-testing --app-url http://localhost:5173 --machine-id <machine-id>
```

`src/scene.ts` holds everything the page derives from a `scene` reply (the version
check, the staleness rule, the colour of each level, the scaling of the shelf boxes) and
`src/scene.test.ts` tests it. `src/main.tsx` connects, polls and draws.

## Release

Push a tag `vX.Y.Z`. CI tests, builds and uploads that build to the Viam registry as
version `X.Y.Z`, using the repository secrets `viam_key_id` and `viam_key_value`. Viam
serves the latest version within a few minutes.

## This repository is public

Commit no real names, machine or organization IDs, hostnames, or pictures from the real
robot: its display shows recipients' names. Tests and examples use made-up data.
