import {
  Card,
  Center,
  Container,
  Image,
  SimpleGrid,
  Skeleton,
  Stack,
  Tabs,
  Text,
} from "@mantine/core";
import { FaUser as IconAvatar } from "@webapp/components/icons";
import type { PublicMember } from "@webapp/server/functions/members";
import { useState } from "react";
import { useFileUrl, useMembers } from "../../hooks/dataQueries";
import {
  buildFunktionaereTabs,
  type FunktionaereMember,
  type FunktionaereTabId,
  isTrainerMember,
  roleLineForTab,
} from "../../utils/homeFunktionaere";
import { DEFAULT_SHUFFLE_SEED } from "../../utils/seededShuffle";
import SectionHeading from "../layout/SectionHeading";
import ScrollAnchor from "./ScrollAnchor";

const tabClassNames = {
  list: "home-funktionaere-tabs-list",
  tab: "home-funktionaere-tabs-tab",
} as const;

export default function HomeMembers({
  initialMembers,
  shuffleSeed = DEFAULT_SHUFFLE_SEED,
}: {
  initialMembers?: Awaited<ReturnType<typeof useMembers>>["data"];
  shuffleSeed?: string;
} = {}) {
  const { data, isPending } = useMembers(
    initialMembers ? { initialData: initialMembers } : undefined,
  );
  const [activeTab, setActiveTab] = useState<FunktionaereTabId>("alle");

  if (isPending && !data) {
    return (
      <Container size="md" py="xl" px={{ base: "lg", md: "xl" }}>
        <Stack>
          <Skeleton height={28} width={180} />
          <Skeleton height={36} width="100%" maw={420} mx="auto" />
          <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="sm">
            <Skeleton height={120} />
            <Skeleton height={120} />
            <Skeleton height={120} />
            <Skeleton height={120} />
          </SimpleGrid>
        </Stack>
      </Container>
    );
  }

  const board = data?.board ?? [];
  const trainers = data?.trainers ?? [];
  const officials = data?.officials ?? [];
  const tabs = buildFunktionaereTabs(
    { board, trainers, officials },
    shuffleSeed,
  );
  const resolvedTab: FunktionaereTabId = tabs.some(
    (tab) => tab.id === activeTab,
  )
    ? activeTab
    : "alle";

  return (
    <Container size="md" py="xl" px={{ base: "lg", md: "xl" }}>
      <ScrollAnchor name="verein" />
      <Stack gap="md">
        <SectionHeading text="Funktionäre" />
        <Tabs
          value={resolvedTab}
          onChange={(value) => {
            if (
              value === "alle" ||
              value === "vorstand" ||
              value === "trainer" ||
              value === "sonstige"
            ) {
              setActiveTab(value);
            }
          }}
          variant="default"
          color="blumine"
          classNames={tabClassNames}
          keepMounted={false}
        >
          <Tabs.List>
            {tabs.map((tab) => (
              <Tabs.Tab key={tab.id} value={tab.id}>
                <Text span inherit display={{ base: "none", xs: "inline" }}>
                  {tab.label} {tab.members.length}
                </Text>
                <Text span inherit display={{ base: "inline", xs: "none" }}>
                  {tab.shortLabel} {tab.members.length}
                </Text>
              </Tabs.Tab>
            ))}
          </Tabs.List>

          {tabs.map((tab) => (
            <Tabs.Panel key={tab.id} value={tab.id} pt="md">
              <FunktionaereGrid
                members={tab.members}
                tabId={tab.id}
                trainers={trainers}
              />
            </Tabs.Panel>
          ))}
        </Tabs>
      </Stack>
    </Container>
  );
}

function FunktionaereGrid({
  members,
  tabId,
  trainers,
}: {
  members: FunktionaereMember[];
  tabId: FunktionaereTabId;
  trainers: PublicMember[];
}) {
  if (members.length === 0) {
    return null;
  }

  return (
    <SimpleGrid
      cols={{ base: 2, sm: 3, md: 5 }}
      spacing="sm"
      verticalSpacing="sm"
    >
      {members.map((member) => (
        <FunktionaereCard
          key={member.id}
          member={member}
          roleLine={roleLineForTab(
            tabId,
            member,
            isTrainerMember(member, trainers),
          )}
        />
      ))}
    </SimpleGrid>
  );
}

function FunktionaereCard({
  member,
  roleLine,
}: {
  member: FunktionaereMember & { avatarUrl?: string };
  roleLine?: string;
}) {
  const {
    id,
    name,
    proxyEmail,
    avatarS3Key,
    avatarUrl: signedAvatarUrl,
  } = member;
  const { data: fetchedAvatarUrl } = useFileUrl(
    signedAvatarUrl ? undefined : (avatarS3Key ?? undefined),
  );
  const avatarUrl = signedAvatarUrl ?? fetchedAvatarUrl;
  const mailto = proxyEmail ? `mailto:${proxyEmail}` : undefined;

  return (
    <Card
      component={mailto ? "a" : "div"}
      href={mailto}
      data-member-id={id}
      withBorder
      radius="md"
      padding="sm"
      bg="white"
    >
      <Stack gap={6} align="center" ta="center">
        <Center
          w={{ base: 56, md: 72 }}
          h={{ base: 56, md: 72 }}
          bg="lion"
          c="white"
          style={{ borderRadius: "50%", overflow: "hidden", flexShrink: 0 }}
        >
          {avatarUrl ? (
            <Image src={avatarUrl} alt={name} w="100%" h="100%" fit="cover" />
          ) : (
            <IconAvatar size={28} />
          )}
        </Center>
        <Text size="sm" fw={400} lh={1.25} lineClamp={2}>
          {name}
        </Text>
        {roleLine ? (
          <Text size="xs" fw={400} lh={1.3} c="blumine" lineClamp={2}>
            {roleLine}
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}
