---------------------------- MODULE InstallLock ----------------------------
EXTENDS Naturals, Sequences, TLC
CONSTANTS Clients, InitialLock
VARIABLES pc, base, lock, registry, commits, observed
vars == <<pc, base, lock, registry, commits, observed>>

Init ==
  /\ pc = [c \in Clients |-> "start"]
  /\ base = [c \in Clients |-> "none"]
  /\ lock = InitialLock
  /\ registry = "base"
  /\ commits = <<>>
  /\ observed = [c \in Clients |-> "none"]

(* deploy: read the registry before planning. *)
Start(c) ==
  /\ pc[c] = "start"
  /\ base' = [base EXCEPT ![c] = registry]
  /\ pc' = [pc EXCEPT ![c] = "observe"]
  /\ UNCHANGED <<lock, registry, commits, observed>>

(* runtime/lock.mjs: observe a marker. A live marker is never reclaimed. *)
Inspect(c) ==
  /\ pc[c] = "observe"
  /\ observed' = [observed EXCEPT ![c] = lock]
  /\ pc' = [pc EXCEPT ![c] = CASE lock = "stale" -> "retire"
                               [] lock = "none" -> "publish"
                               [] OTHER -> "done"]
  /\ UNCHANGED <<base, lock, registry, commits>>

(* retire removes only the observed unique marker. Legacy unlink cannot
   remove a directory. An empty directory cannot exclude a new owner. *)
Retire(c) ==
  /\ pc[c] = "retire"
  /\ lock' = IF lock = observed[c] THEN "none" ELSE lock
  /\ pc' = [pc EXCEPT ![c] = "publish"]
  /\ UNCHANGED <<base, registry, commits, observed>>

(* rename(stage, path) cannot replace a nonempty directory. *)
Acquire(c) ==
  /\ pc[c] = "publish"
  /\ lock' = IF lock = "none" THEN c ELSE lock
  /\ pc' = [pc EXCEPT ![c] = IF lock = "none" THEN "in" ELSE "done"]
  /\ UNCHANGED <<base, registry, commits, observed>>

(* skill-placement.mjs: compare the current registry with the planning snapshot. *)
Recheck(c) ==
  /\ pc[c] = "in"
  /\ pc' = [pc EXCEPT ![c] = IF registry = base[c] THEN "commit" ELSE "release"]
  /\ UNCHANGED <<base, lock, registry, commits, observed>>

(* transaction.mjs: last rename publishes the registry. *)
Commit(c) ==
  /\ pc[c] = "commit"
  /\ registry' = c
  /\ commits' = Append(commits,c)
  /\ pc' = [pc EXCEPT ![c] = "release"]
  /\ UNCHANGED <<base, lock, observed>>

Release(c) ==
  /\ pc[c] = "release"
  /\ lock' = IF lock = c THEN "none" ELSE lock
  /\ pc' = [pc EXCEPT ![c] = "done"]
  /\ UNCHANGED <<base, registry, commits, observed>>

Next ==
  \E c \in Clients :
    \/ Start(c)
    \/ Inspect(c)
    \/ Retire(c)
    \/ Acquire(c)
    \/ Recheck(c)
    \/ Commit(c)
    \/ Release(c)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ pc \in [Clients -> {"start","observe","retire","publish","in","commit","release","done"}]
  /\ lock \in {"none", "stale"} \cup Clients
  /\ registry \in {"base"} \cup Clients
  /\ observed \in [Clients -> {"none", "stale"} \cup Clients]
  /\ base \in [Clients -> {"none", "base"} \cup Clients]

InCritical(c) == pc[c] \in {"in", "commit", "release"}

MutualExclusion ==
  \A c, d \in Clients : (c /= d) => ~(InCritical(c) /\ InCritical(d))

SerializableRegistry ==
  \A i \in DOMAIN commits : i < Len(commits) => base[commits[i + 1]] = commits[i]

OwnerPresent == \A c \in Clients : InCritical(c) => lock = c
=============================================================================
