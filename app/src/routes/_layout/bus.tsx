import {
  Alert,
  Anchor,
  Button,
  Card,
  Center,
  Container,
  Group,
  Stack,
  Table,
} from "@mantine/core";
import {
  Calendar,
  type CalendarProps,
  type DateStringValue,
} from "@mantine/dates";
import { Club } from "@project.config";
import { createFileRoute, Link } from "@tanstack/react-router";
import CardTitle from "@webapp/components/CardTitle";
import PageWithHeading from "@webapp/components/layout/PageWithHeading";
import { listPublicBusAvailabilityFn } from "@webapp/server/functions/bus";
import { buildRouteHead } from "@webapp/utils/seo";
import dayjs from "dayjs";
import { useState } from "react";

export const Route = createFileRoute("/_layout/bus")({
  loader: async () => {
    const data = await listPublicBusAvailabilityFn();
    const bookings = (data.items || [])?.sort(
      (a, b) => dayjs(a.from).unix() - dayjs(b.from).unix(),
    );
    return { bookings };
  },
  head: () =>
    buildRouteHead({
      title: "Vereinsbus",
      description:
        "Verfügbarkeit und Buchung des Vereinsbusses des Volleyballclub Müllheim e.V.",
      path: "/bus",
    }),
  component: RouteComponent,
});

function RouteComponent() {
  const { bookings } = Route.useLoaderData();

  const bookingsFuture = bookings.filter((b) => dayjs(b.to).isAfter(dayjs()));

  const [selectedDates, setSelectedDates] = useState<DateStringValue[]>([]);

  const dates = new Map<DateStringValue, string>();
  let lastDate = dayjs();
  for (const booking of bookings) {
    let cursor = dayjs(booking.from);
    const end = dayjs(booking.to);
    while (!cursor.isAfter(end, "day")) {
      dates.set(cursor.format("YYYY-MM-DD"), booking.id);
      cursor = cursor.add(1, "day");
    }
    if (end.isAfter(lastDate)) lastDate = end;
  }

  const CalendarConfig: CalendarProps = {
    highlightToday: true,
    hideOutsideDates: true,
    maxLevel: "month",
    minDate: dayjs().startOf("day").toDate(),
    maxDate: lastDate.endOf("month").toDate(),
    getDayProps: (date: DateStringValue) => {
      // date is a DateStringValue in "YYYY-MM-DD" format
      const hasDate = dates.has(date);
      const isToday = dayjs().isSame(date, "date");
      let bgColor: string | undefined;
      if (hasDate) bgColor = "onyx";
      if (isToday) bgColor = "lion";
      if (hasDate && isToday) bgColor = "blumine";
      if (selectedDates.includes(date)) bgColor = "turquoise";

      return {
        selected: selectedDates.includes(date),
        bg: bgColor,
        c: bgColor ? "white" : undefined,
        onClick: () => {
          if (hasDate) {
            if (selectedDates.includes(date)) {
              setSelectedDates((current) =>
                current.filter((d) => !dayjs(d).isSame(date, "date")),
              );
            } else {
              setSelectedDates((current) => [...current, date]);
            }
          }
        },
      };
    },
  };

  return (
    <PageWithHeading title="Vereinsbus">
      <Container size="md">
        <Stack>
          <Alert variant="white">
            Die Verfügbarkeit des Vereinsbusses wird von mehreren Funktionären
            gemeinsam verwaltet. Bei Fragen wende dich bitte an{" "}
            <Anchor size="sm" href={`mailto:${Club.email}`} underline="never">
              {Club.email}
            </Anchor>
            .
          </Alert>
          <Card>
            <Center>
              <Calendar
                {...CalendarConfig}
                numberOfColumns={1}
                hiddenFrom="sm"
              />
              <Calendar
                {...CalendarConfig}
                numberOfColumns={2}
                visibleFrom="sm"
                hiddenFrom="md"
              />
              <Calendar
                {...CalendarConfig}
                numberOfColumns={3}
                visibleFrom="md"
              />
            </Center>
          </Card>
          {bookingsFuture.length > 0 && (
            <Card>
              <Stack gap="xs">
                <CardTitle>Buchungen</CardTitle>
                <Table striped highlightOnHover withRowBorders>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Datum</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {bookingsFuture?.map((booking) => {
                      const start = dayjs(booking.from);
                      const end = dayjs(booking.to);
                      const isSelected = selectedDates.some((d) => {
                        const selected = dayjs(d);
                        return (
                          (selected.isSame(start, "date") ||
                            selected.isAfter(start, "date")) &&
                          (selected.isSame(end, "date") ||
                            selected.isBefore(end, "date"))
                        );
                      });
                      return (
                        <Table.Tr
                          key={booking.id}
                          bg={isSelected ? "turquoise" : undefined}
                          c={isSelected ? "white" : undefined}
                        >
                          <Table.Td>
                            {start.isSame(end, "date")
                              ? start.format("DD.MM.YYYY")
                              : `${start.format("DD.MM")} - ${end.format("DD.MM.YY")}`}
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Stack>
            </Card>
          )}

          <Group justify="right">
            <Button
              component={Link}
              to="/admin/bus"
              target="_blank"
              variant="light"
            >
              Bearbeiten
            </Button>
          </Group>
        </Stack>
      </Container>
    </PageWithHeading>
  );
}
