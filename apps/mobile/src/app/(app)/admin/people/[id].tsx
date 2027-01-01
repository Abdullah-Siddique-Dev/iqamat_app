import { ASSIGNABLE_ROLES, type AssignableRole, PERMISSION_KEYS, type Person } from '@iqamat/contracts';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  useApprove,
  useDeletePerson,
  usePerson,
  useReject,
  useRequestRole,
  useSetCard,
  useSetPermission,
  useSetRole,
} from '@/api/admin';
import { useCardOptions, useMe } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { CardPicker } from '@/components/CardPicker';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { SwitchRow } from '@/components/SwitchRow';
import { day } from '@/i18n/dates';
import { strings } from '@/i18n/en';

const ROLES = ASSIGNABLE_ROLES.map((value) => ({ value, label: strings.roles[value] }));
const text = strings.person;

/** One person, and only the changes the API says the viewer can make. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = usePerson(id);
  return (
    <Screen kind="page" title={person.data?.fullName ?? text.title}>
      <Loaded query={person}>
        {(data) => (
          <>
            <Facts person={data} />
            {data.deletionRequestedAt && <Notice kind="info" text={text.wantsDeletion(day(data.deletionRequestedAt))} />}
            {data.can.decideSignUp && <Decision person={data} />}
            {(data.can.setRole || data.can.requestRole) && <Role person={data} />}
            {data.can.setCard && <Card person={data} />}
            {data.can.setPermissions && <Permissions person={data} />}
            {data.can.delete && <Deletion person={data} />}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Facts({ person }: { person: Person }) {
  const facts = [
    strings.userStatus[person.status],
    person.roleKey && strings.roles[person.roleKey],
    person.cardName && (person.cardId === null ? text.wantsCard(person.cardName) : text.card(person.cardName)),
    person.email,
    text.since(day(person.createdAt)),
  ];
  return <Body>{facts.filter(Boolean).join('\n')}</Body>;
}

/** Role and card are given together (prd.md J5). */
function Decision({ person }: { person: Person }) {
  const { data: me } = useMe(true);
  const cards = useCardOptions();
  const approve = useApprove(person.id);
  const reject = useReject(person.id);
  const [roleKey, setRoleKey] = useState<AssignableRole>('general_member');
  const [cardId, setCardId] = useState(person.requestedCardId ?? undefined);
  return (
    <Panel title={text.decision} note={text.decisionNote}>
      {me?.can.setRoles && <ChoiceGroup label={text.role} options={ROLES} selected={roleKey} onSelect={setRoleKey} />}
      {me?.can.setCards && (
        <Loaded query={cards}>
          {(options) => <CardPicker label={text.cardTitle} cards={options} selectedId={cardId} onSelect={setCardId} />}
        </Loaded>
      )}
      {approve.error && <Notice kind="error" text={errorText(approve.error)} />}
      <Button
        label={text.approve}
        onPress={() => cardId !== undefined && approve.mutate({ roleKey, cardId })}
        busy={approve.isPending}
        disabled={cardId === undefined}
      />
      {person.status === 'pending' && (
        <ConfirmButton
          danger
          label={text.reject}
          title={text.rejectTitle(person.fullName)}
          text={text.rejectText}
          change={reject}
        />
      )}
    </Panel>
  );
}

function Role({ person }: { person: Person }) {
  const setRole = useSetRole(person.id);
  const request = useRequestRole();
  const now = ASSIGNABLE_ROLES.find((key) => key === person.roleKey) ?? 'general_member';
  const [roleKey, setRoleKey] = useState(now);
  const direct = person.can.setRole;
  const change = direct
    ? { ...setRole, mutate: (_input: void, options: object) => setRole.mutate(roleKey, options) }
    : { ...request, mutate: (_input: void, options: object) => request.mutate({ userId: person.id, roleKey }, options) };
  return (
    <Panel title={text.role} note={direct ? text.roleNote : text.roleRequestNote}>
      <ChoiceGroup label={text.role} options={ROLES} selected={roleKey} onSelect={setRoleKey} />
      {request.isSuccess && <Notice kind="info" text={text.requestSent} />}
      {roleKey !== now && (
        <ConfirmButton
          label={direct ? text.saveRole : text.sendRole}
          title={text.roleTitle(person.fullName, strings.roles[roleKey])}
          text={direct ? text.roleText : text.roleRequestText}
          change={change}
          onDone={direct ? undefined : () => setRoleKey(now)} // a request changes nothing yet
        />
      )}
    </Panel>
  );
}

function Card({ person }: { person: Person }) {
  const cards = useCardOptions();
  const setCard = useSetCard(person.id);
  const [cardId, setCardId] = useState(person.cardId ?? undefined);
  return (
    <Panel title={text.cardTitle} note={text.cardNote}>
      <Loaded query={cards}>
        {(options) => <CardPicker label={text.cardTitle} cards={options} selectedId={cardId} onSelect={setCardId} />}
      </Loaded>
      {setCard.error && <Notice kind="error" text={errorText(setCard.error)} />}
      {cardId !== undefined && cardId !== person.cardId && (
        <Button label={text.saveCard} onPress={() => setCard.mutate(cardId)} busy={setCard.isPending} />
      )}
    </Panel>
  );
}

function Permissions({ person }: { person: Person }) {
  const setPermission = useSetPermission(person.id);
  const held = person.permissions ?? [];
  return (
    <Panel title={text.permissions} note={text.permissionsNote}>
      {setPermission.error && <Notice kind="error" text={errorText(setPermission.error)} />}
      {PERMISSION_KEYS.map((key) => (
        <SwitchRow
          key={key}
          label={strings.permissions[key]}
          value={held.includes(key)}
          disabled={setPermission.isPending}
          onChange={(granted) => setPermission.mutate({ key, granted })}
        />
      ))}
    </Panel>
  );
}

function Deletion({ person }: { person: Person }) {
  const router = useRouter();
  const remove = useDeletePerson(person.id);
  return (
    <ConfirmButton
      danger
      label={text.delete}
      title={text.deleteTitle(person.fullName)}
      text={text.deleteText}
      change={remove}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
