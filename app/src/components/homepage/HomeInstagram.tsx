import { Box, Container, Overlay, SimpleGrid, Stack } from "@mantine/core";
import { StaticBackgroundImage } from "../StaticBackgroundImage";
import type { BeholdPost } from "@/lambda/social/types";
import InstagramCard from "../InstagramCard";
import SectionHeading from "../layout/SectionHeading";
import ScrollAnchor from "./ScrollAnchor";

interface HomeInstagramProps {
  posts: BeholdPost[];
  hideHeading?: boolean;
  /** When false (Activity-hidden tab), video elements must not preload media. */
  tabVisible?: boolean;
}

export default function HomeInstagram({
  posts,
  hideHeading = false,
  tabVisible = true,
}: HomeInstagramProps) {
  if (posts.length === 0) return null;

  const grid = (
    <SimpleGrid cols={{ base: 1, md: 2 }}>
      {posts.map((post) => (
        <InstagramCard key={post.id} {...post} tabVisible={tabVisible} />
      ))}
    </SimpleGrid>
  );

  if (hideHeading) {
    return grid;
  }

  return (
    <Box bg="onyx">
      <StaticBackgroundImage
        imageId="backgrounds/pageheading"
        py="md"
        style={{ zIndex: 0 }}
        pos="relative"
      >
        <Container size="xl" py="md" px={{ base: "lg", md: "xl" }}>
          <ScrollAnchor name="instagram" />
          <Stack>
            <SectionHeading text="Instagram" color="white" />
            {grid}
          </Stack>
        </Container>
        <Overlay
          backgroundOpacity={0.98}
          color="var(--mantine-color-onyx-filled)"
          blur={2}
          zIndex={-1}
        />
      </StaticBackgroundImage>
    </Box>
  );
}
