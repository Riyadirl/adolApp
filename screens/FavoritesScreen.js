import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    Image,
    RefreshControl,
    SafeAreaView,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../scr/config';


const FavoritesScreen = () => {
    const navigation = useNavigation();
    const [favorites, setFavorites] = useState([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const loadFavorites = React.useCallback(async () => {
        try {
            setLoading(true);
            const token = await AsyncStorage.getItem('access_token');
            const res = await fetch(`${BASE_URL}/api/community/posts/`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setFavorites((data.data.posts || []).filter((post) => post.user_interaction?.is_saved));
            }
        } catch (e) { /* keep current list offline */ }
        finally { setLoading(false); setRefreshing(false); }
    }, []);

    useFocusEffect(React.useCallback(() => { loadFavorites(); }, [loadFavorites]));

    const handleRefresh = () => { setRefreshing(true); loadFavorites(); };

    const toggleLike = async (postId) => {
        // Bookmark button unsaves the post on the backend and removes it here.
        setFavorites((prev) => prev.filter((post) => post.id !== postId));
        try {
            const token = await AsyncStorage.getItem('access_token');
            await fetch(`${BASE_URL}/api/community/posts/${postId}/save/`, {
                method: 'POST', headers: { Authorization: `Bearer ${token}` },
            });
        } catch (e) { loadFavorites(); }
    };

    const renderPost = ({ item }) => {
        return (
            <TouchableOpacity
                style={styles.card}
                activeOpacity={0.9}
                onPress={() => navigation.navigate('PostDetail', { postId: item.id })}
            >
                {item.images?.length > 0 ? (
                    <Image source={{ uri: item.images[0] }} style={styles.image} resizeMode="cover" />
                ) : null}

                <TouchableOpacity
                    style={styles.favoriteBtn}
                    onPress={() => toggleLike(item.id)}
                >
                    <Icon
                        name="bookmark"
                        size={18}
                        color={'#e74c3c'}
                    />
                </TouchableOpacity>

                <View style={styles.cardContent}>
                    {item.title ? <Text style={styles.title}>{item.title}</Text> : null}
                    <Text style={styles.content} numberOfLines={6}>
                        {item.content}
                    </Text>
                    <View style={styles.socialRow}>
                        <View style={styles.socialItem}>
                            <Icon name="heart" size={16} color={item.liked ? '#e74c3c' : '#888'} />
                            <Text style={styles.socialText}>{item.stats?.reactions_count || 0}</Text>
                        </View>
                        <View style={styles.socialItem}>
                            <Icon name="message-circle" size={16} color="#888" />
                            <Text style={styles.socialText}>{item.stats?.comments_count || 0}</Text>
                        </View>
                        <View style={styles.socialItem}>
                            <Icon name="eye" size={16} color="#888" />
                            <Text style={styles.socialText}>{item.stats?.views_count || 0}</Text>
                        </View>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerText}>Favorites Posts</Text>
                <Icon name="star" size={24} color="#FFDC60" style={styles.headerIcon} />
            </View>

            <FlatList
                data={favorites}
                renderItem={renderPost}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={{ paddingTop: 60, paddingBottom: 20 }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                }
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={<Text style={{ textAlign: 'center', color: '#777', marginTop: 30 }}>No saved posts yet. Tap the bookmark on a community post to save it here.</Text>}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#E8F9FF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 15,
        backgroundColor: '#E8F9FF',
        borderBottomWidth: 1,
        borderBottomColor: '#ddd',
        elevation: 2,
    },
    headerText: {
        fontSize: 24,
        fontWeight: '700',
        color: '#333',
        marginRight: 10,
    },
    headerIcon: {
        marginLeft: 10,
    },
    card: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginBottom: 16,
        borderRadius: 12,
        overflow: 'hidden',
        elevation: 2,
    },
    image: {
        width: '100%',
        height: 180,
    },
    favoriteBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: '#fff',
        padding: 6,
        borderRadius: 20,
        elevation: 2,
    },
    cardContent: {
        padding: 12,
    },
    title: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 8,
        color: '#333',
    },
    content: {
        fontSize: 14,
        color: '#444',
        lineHeight: 20,
        marginBottom: 12,
    },
    socialRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingTop: 4,
    },
    socialItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    socialText: {
        fontSize: 13,
        color: '#666',
    },
});

export default FavoritesScreen;
