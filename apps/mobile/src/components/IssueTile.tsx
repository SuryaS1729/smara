import { BookOpen } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { Image, Pressable, Text, View, type ViewStyle } from "react-native";
import { API_BASE_URL } from "../lib/api";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const SHORT_MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

function formatIssueDate(localDate: string): string {
  const parts = localDate.split("-");
  if (parts.length !== 3) return localDate;
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (m < 0 || m > 11 || Number.isNaN(d)) return localDate;
  return `${SHORT_MONTHS[m]} ${d}`;
}

export interface IssueTileData {
  id: string;
  localDate: string;
  title: string;
  genre: string;
  imageUrl: string | null;
  readCompletedAt: number | null;
}

export function IssueTile({
  issue,
  imageHeaders,
  onPress,
  style,
}: {
  issue: IssueTileData;
  imageHeaders: Record<string, string> | null;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const theme = useSmaraTheme();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setImageFailed(false);
    setImageLoaded(false);
  }, [issue.id, issue.imageUrl]);

  const showImage = Boolean(issue.imageUrl && !imageFailed && imageHeaders);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Read issue: ${issue.title}`}
      style={({ pressed }) => [
        {
          backgroundColor: theme.surface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: "rgba(0, 0, 0, 0.045)",
          overflow: "hidden",
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        CARD_SHADOW,
        style,
      ]}
    >
      {/* 16:10 Editorial Illustration Preview */}
      <View
        style={{
          width: "100%",
          aspectRatio: 16 / 10,
          backgroundColor: showImage && imageLoaded ? theme.surface : theme.surfaceMuted,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderBottomWidth: 1,
          borderBottomColor: "rgba(0, 0, 0, 0.035)",
        }}
      >
        {showImage ? (
          <Image
            source={{
              uri: `${API_BASE_URL}${issue.imageUrl}`,
              headers: imageHeaders ?? undefined,
            }}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageFailed(true)}
            resizeMode="cover"
            accessibilityLabel={`Illustration for ${issue.title}`}
            style={{
              width: "100%",
              height: "100%",
              ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
            }}
          />
        ) : (
          <BookOpen size={18} strokeWidth={1.6} color={theme.textSubtle} />
        )}
      </View>

      {/* Issue Title & Metadata */}
      <View style={{ padding: 13, gap: 6, flex: 1, justifyContent: "space-between" }}>
        <View style={{ gap: 5 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 11,
                color: theme.textSubtle,
              }}
            >
              {formatIssueDate(issue.localDate)}
            </Text>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: issue.readCompletedAt ? theme.success : theme.border,
              }}
            />
          </View>

          <Text
            numberOfLines={2}
            style={{
              fontFamily: theme.serifFont,
              fontSize: 16,
              lineHeight: 20.5,
              color: theme.text,
              letterSpacing: -0.15,
            }}
          >
            {issue.title}
          </Text>
        </View>

        <Text
          numberOfLines={1}
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 11,
            color: theme.textSubtle,
          }}
        >
          {issue.genre.replace(/_/g, " ")}
        </Text>
      </View>
    </Pressable>
  );
}
