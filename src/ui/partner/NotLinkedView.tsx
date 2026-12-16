import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import {
  useAcceptInvite,
  useAcceptInviteFrom,
  useCreateInvite,
  useDeclineInvite,
  useInviteByUsername,
  usePendingInvites,
  type PendingInvite,
} from '@/data';

import { Button } from '../Button';
import { Card } from '../Card';
import { Input } from '../Input';
import { Text } from '../Text';
import { canCopy, copyText } from './clipboard';
import { shortDate } from './format';

function ErrorText({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

function InviteByUsernameCard() {
  const [name, setName] = useState('');
  const invite = useInviteByUsername();
  const send = () =>
    invite.mutate(name, {
      onSuccess: () => setName(''),
    });
  return (
    <Card className="gap-3">
      <Text variant="heading">Invite by username</Text>
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Input
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (invite.error) invite.reset();
            }}
            placeholder="@username"
            accessibilityLabel="Partner's username"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={send}
            testID="invite-username-input"
          />
        </View>
        <Button
          label="Send"
          onPress={send}
          loading={invite.isPending}
          disabled={name.trim() === ''}
        />
      </View>
      {invite.isSuccess ? (
        <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
          Invite sent to @{invite.data}
        </Text>
      ) : null}
      <ErrorText message={invite.error?.message} />
    </Card>
  );
}

function ShareCodeCard({ codeInvite }: { codeInvite: PendingInvite | undefined }) {
  const create = useCreateInvite();
  const [copied, setCopied] = useState(false);
  // The mutation stays pending until pending_invites has refetched, so the list is the source.
  const code = codeInvite?.invite_code ?? null;
  return (
    <Card className="gap-3">
      <Text variant="heading">Share a code</Text>
      {code ? (
        <>
          <Text
            variant="display"
            selectable
            className="tracking-[4px]"
            accessibilityLabel={`Invite code ${code.split('').join(' ')}`}
            testID="invite-code"
          >
            {code}
          </Text>
          {codeInvite ? (
            <Text variant="caption" muted>
              Expires {shortDate(codeInvite.expires_at)}
            </Text>
          ) : null}
          {canCopy() ? (
            <Button
              label={copied ? 'Copied' : 'Copy'}
              variant="ghost"
              onPress={() => void copyText(code).then(setCopied)}
            />
          ) : (
            <Text variant="caption" muted>
              Press and hold the code to copy it.
            </Text>
          )}
        </>
      ) : (
        <>
          <Text variant="caption" muted>
            Your partner enters this code in their app. It lasts 7 days.
          </Text>
          <Button
            label="Get invite code"
            variant="ghost"
            onPress={() => create.mutate()}
            loading={create.isPending}
          />
        </>
      )}
      <ErrorText message={create.error?.message} />
    </Card>
  );
}

function JoinCodeCard() {
  const [code, setCode] = useState('');
  const accept = useAcceptInvite();
  const join = () => accept.mutate(code);
  return (
    <Card className="gap-3">
      <Text variant="heading">Have a code?</Text>
      <View className="flex-row items-start gap-2">
        <View className="flex-1">
          <Input
            value={code}
            onChangeText={(t) => {
              setCode(t);
              if (accept.error) accept.reset();
            }}
            placeholder="ABCD2345"
            accessibilityLabel="Invite code"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={12}
            returnKeyType="join"
            onSubmitEditing={join}
            testID="join-code-input"
          />
        </View>
        <Button
          label="Join"
          onPress={join}
          loading={accept.isPending}
          disabled={code.trim() === ''}
        />
      </View>
      <ErrorText message={accept.error?.message} />
    </Card>
  );
}

function InviteRow({ invite, children }: { invite: PendingInvite; children: ReactNode }) {
  const title =
    invite.direction === 'incoming'
      ? `@${invite.other_username ?? 'someone'} wants to link`
      : invite.other_username
        ? `Waiting for @${invite.other_username}`
        : `Code ${invite.invite_code ?? ''} · expires ${shortDate(invite.expires_at)}`;
  return (
    <View className="gap-2" testID={`invite-${invite.direction}`}>
      <Text className="font-semibold">{title}</Text>
      <View className="flex-row gap-2">{children}</View>
    </View>
  );
}

function InviteLists({ invites }: { invites: PendingInvite[] }) {
  const acceptFrom = useAcceptInviteFrom();
  const decline = useDeclineInvite();
  const incoming = invites.filter((i) => i.direction === 'incoming');
  const outgoing = invites.filter((i) => i.direction === 'outgoing');
  const busy = acceptFrom.isPending || decline.isPending;
  const error = acceptFrom.error?.message ?? decline.error?.message;
  return (
    <>
      {incoming.length > 0 ? (
        <Card className="gap-3">
          <Text variant="heading">Invites for you</Text>
          {incoming.map((i) => (
            <InviteRow key={i.link_id} invite={i}>
              <Button
                label="Accept"
                onPress={() => acceptFrom.mutate(i.link_id)}
                loading={acceptFrom.isPending && acceptFrom.variables === i.link_id}
                disabled={busy}
              />
              <Button
                label="Decline"
                variant="ghost"
                onPress={() => decline.mutate(i.link_id)}
                loading={decline.isPending && decline.variables === i.link_id}
                disabled={busy}
              />
            </InviteRow>
          ))}
        </Card>
      ) : null}
      {outgoing.length > 0 ? (
        <Card className="gap-3">
          <Text variant="heading">Pending</Text>
          {outgoing.map((i) => (
            <InviteRow key={i.link_id} invite={i}>
              <Button
                label="Cancel"
                variant="ghost"
                accessibilityLabel="Cancel invite"
                onPress={() => decline.mutate(i.link_id)}
                loading={decline.isPending && decline.variables === i.link_id}
                disabled={busy}
              />
            </InviteRow>
          ))}
        </Card>
      ) : null}
      <ErrorText message={error} />
    </>
  );
}

/** Partner screen content while unlinked: invite, share or join a code, open invites. */
export function NotLinkedView() {
  const pending = usePendingInvites();
  const invites = pending.data ?? [];
  const codeInvite = invites.find(
    (i) => i.direction === 'outgoing' && i.other_username === null && i.invite_code,
  );
  const sentToUser = invites.find((i) => i.direction === 'outgoing' && i.other_username !== null);
  return (
    <>
      <Text variant="caption" muted>
        Link with one partner to see each other&apos;s shared cycle and recipes. Sharing is
        read-only and you choose what to share.
      </Text>
      <InviteLists invites={invites} />
      {/* A pending username invite blocks every other way to link (the RPCs reject them), so
          hide those options instead of letting them fail. A pending code invite doesn't block:
          inviting or joining revokes it. */}
      {sentToUser ? (
        <Text variant="caption" muted>
          Cancel the pending invite to @{sentToUser.other_username} to link with someone else.
        </Text>
      ) : (
        <>
          <InviteByUsernameCard />
          <ShareCodeCard codeInvite={codeInvite} />
          <JoinCodeCard />
        </>
      )}
      <ErrorText message={pending.error?.message} />
    </>
  );
}
