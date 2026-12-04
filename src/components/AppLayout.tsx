// components/AppLayout.tsx
"use client";

import { ReactNode } from "react";
import { Box, Flex, Heading } from "@chakra-ui/react";

type AppLayoutProps = {
  children: ReactNode;
};

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <Flex direction="column" minH="100vh" bg="gray.100">
      <Box as="header" bg="blue.600" color="white" py={4} px={6}>
        <Heading size="lg">Sleep & Circadian Neuromodulation Assistant</Heading>
      </Box>

      <Flex as="main" flex="1" justify="center" px={4} py={6}>
        <Box
          w="full"
          maxW="900px"
          bg="white"
          boxShadow="md"
          borderRadius="lg"
          p={6}
        >
          {children}
        </Box>
      </Flex>
      <Box as="footer" px={6} py={4}>Pain Neuroscience Research Lab · College of Nursing · The University of Arizona</Box>
    </Flex>
  );
}