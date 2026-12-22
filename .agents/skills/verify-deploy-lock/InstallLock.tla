---------------------------- MODULE InstallLock ----------------------------
(* Model of the installer lock and registry compare-and-swap in
   skill-placement.mjs. Each action is one filesystem step in acquireLock()
   or deploy(); comments name the code line it mirrors. *)
EXTENDS Naturals, Sequences, TLC

CONSTANTS Clients, InitialLock

VARIABLES pc, base, committed, lock, registry, commits, observed

vars == <<pc, base, committed, lock, registry, commits, observed>>

Init ==
  /\ pc = [c \in Clients |-> "start"]
  /\ base = [c \in Clients |-> "none"]
  /\ committed = [c \in Clients |-> FALSE]
  /\ lock = IF InitialLock = "stale" THEN "stale" ELSE "none"
  /\ registry = "base"
  /\ commits = <<>>
  /\ observed = [c \in Clients |-> "none"]

(* deploy() line 489: const previous = registry(home) *)
Start(c) ==
  /\ pc[c] = "start"
  /\ base' = [base EXCEPT ![c] = registry]
  /\ pc' = [pc EXCEPT ![c] = "try"]
  /\ UNCHANGED <<committed, lock, registry, commits, observed>>

(* acquireLock() line 461: writeFileSync(lock, payload, { flag: 'wx' }) succeeds *)
TryCreate(c) ==
  /\ pc[c] = "try"
  /\ lock = "none"
  /\ lock' = c
  /\ pc' = [pc EXCEPT ![c] = "in"]
  /\ UNCHANGED <<base, committed, registry, commits, observed>>

(* acquireLock() line 461 raises EEXIST *)
CreateExists(c) ==
  /\ pc[c] = "try"
  /\ lock /= "none"
  /\ pc' = [pc EXCEPT ![c] = "exist"]
  /\ UNCHANGED <<base, committed, lock, registry, commits, observed>>

(* acquireLock() line 466: const raw = readFileSync(lock, 'utf8') *)
ReadLock(c) ==
  /\ pc[c] = "exist"
  /\ IF lock /= "none"
       THEN /\ observed' = [observed EXCEPT ![c] = lock]
            /\ pc' = [pc EXCEPT ![c] = "check"]
            /\ UNCHANGED <<base, committed, lock, registry, commits>>
       ELSE /\ pc' = [pc EXCEPT ![c] = "done"]
            /\ UNCHANGED <<base, committed, lock, registry, commits, observed>>

(* acquireLock() line 468: parsed dead pid and !isPidAlive(parsed.pid) *)
CheckDead(c) ==
  /\ pc[c] = "check"
  /\ IF observed[c] = "stale"
       THEN pc' = [pc EXCEPT ![c] = "remove"]
       ELSE pc' = [pc EXCEPT ![c] = "done"]
  /\ UNCHANGED <<base, committed, lock, registry, commits, observed>>

(* acquireLock() line 469: rmSync(lock, { force: true }) deletes whatever lock now exists *)
RemoveStale(c) ==
  /\ pc[c] = "remove"
  /\ lock' = "none"
  /\ pc' = [pc EXCEPT ![c] = "recreate"]
  /\ UNCHANGED <<base, committed, registry, commits, observed>>

(* acquireLock() line 470: writeFileSync(lock, payload, { flag: 'wx' }) succeeds *)
Recreate(c) ==
  /\ pc[c] = "recreate"
  /\ lock = "none"
  /\ lock' = c
  /\ pc' = [pc EXCEPT ![c] = "in"]
  /\ UNCHANGED <<base, committed, registry, commits, observed>>

(* acquireLock() line 470 raises EEXIST *)
RecreateFails(c) ==
  /\ pc[c] = "recreate"
  /\ lock /= "none"
  /\ pc' = [pc EXCEPT ![c] = "done"]
  /\ UNCHANGED <<base, committed, lock, registry, commits, observed>>

(* deploy() line 733: currentHash !== previous.checksum rejects a stale base *)
Recheck(c) ==
  /\ pc[c] = "in"
  /\ IF registry = base[c]
       THEN pc' = [pc EXCEPT ![c] = "commit"]
       ELSE pc' = [pc EXCEPT ![c] = "release"]
  /\ UNCHANGED <<base, committed, lock, registry, commits, observed>>

(* deploy() lines 695 and 742: registry written from the snapshot read at line 489 *)
Commit(c) ==
  /\ pc[c] = "commit"
  /\ registry' = c
  /\ committed' = [committed EXCEPT ![c] = TRUE]
  /\ commits' = Append(commits, c)
  /\ pc' = [pc EXCEPT ![c] = "release"]
  /\ UNCHANGED <<base, lock, observed>>

(* deploy() line 754 and catch line 750: rmSync(lock, { force: true }) without an owner check *)
Release(c) ==
  /\ pc[c] = "release"
  /\ lock' = "none"
  /\ pc' = [pc EXCEPT ![c] = "done"]
  /\ UNCHANGED <<base, committed, registry, commits, observed>>

Next ==
  \E c \in Clients :
    \/ Start(c)
    \/ TryCreate(c)
    \/ CreateExists(c)
    \/ ReadLock(c)
    \/ CheckDead(c)
    \/ RemoveStale(c)
    \/ Recreate(c)
    \/ RecreateFails(c)
    \/ Recheck(c)
    \/ Commit(c)
    \/ Release(c)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ pc \in [Clients -> {"start", "try", "exist", "check", "remove", "recreate", "in", "commit", "release", "done"}]
  /\ lock \in {"none", "stale"} \cup Clients
  /\ registry \in {"base"} \cup Clients
  /\ observed \in [Clients -> {"none", "stale"} \cup Clients]
  /\ base \in [Clients -> {"none", "base"} \cup Clients]
  /\ committed \in [Clients -> BOOLEAN]

InCritical(c) == pc[c] \in {"in", "commit", "release"}

MutualExclusion ==
  \A c, d \in Clients : (c /= d) => ~(InCritical(c) /\ InCritical(d))

SerializableRegistry ==
  \A i \in DOMAIN commits : i < Len(commits) => base[commits[i + 1]] = commits[i]

=============================================================================
